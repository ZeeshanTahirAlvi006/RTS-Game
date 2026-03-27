const express = require('express');
const { authMiddleware } = require('../middleware/auth');
const User = require('../models/User');
const Base = require('../models/Base');
const Unit = require('../models/Unit');
const { calculateResources, claimResources } = require('../engine/resourceEngine');
const { getInterpolatedPosition, finalizeArrival } = require('../engine/movementEngine');
const { UNIT_STATS, getSectorId } = require('../../../shared/constants');

const router = express.Router();

// All game routes require authentication
router.use(authMiddleware);

// ── Get full game state for the logged-in player ────────────
router.get('/state', async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const base = await Base.findOne({ ownerId: user._id });
    const units = await Unit.find({ ownerId: user._id });

    // Compute on-the-fly resources
    const resources = calculateResources(user, base?.level || 1);

    // Interpolate unit positions
    const now = new Date();
    const unitsWithPos = units.map(u => {
      const pos = getInterpolatedPosition(u, now);
      return {
        _id: u._id,
        type: u.type,
        position: { x: pos.x, y: pos.y },
        targetPos: u.targetPos,
        hasArrived: pos.hasArrived,
        health: u.health,
        attack: u.attack,
        armor: u.armor,
        speed: u.speed,
        sectorId: u.sectorId,
      };
    });

    res.json({
      user: { _id: user._id, username: user.username, gold: resources.gold, xp: resources.xp },
      base,
      units: unitsWithPos,
    });
  } catch (err) {
    console.error('Game state error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ── Claim accrued resources ─────────────────────────────────
router.post('/claim-resources', async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const base = await Base.findOne({ ownerId: user._id });
    const saved = await claimResources(user, base?.level || 1);

    res.json({ gold: saved.gold, xp: saved.xp });
  } catch (err) {
    console.error('Claim resources error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ── Train a unit ────────────────────────────────────────────
router.post('/train', async (req, res) => {
  try {
    const { unitType } = req.body;
    const stats = UNIT_STATS[unitType];
    if (!stats) {
      return res.status(400).json({ error: `Invalid unit type: ${unitType}` });
    }

    const user = await User.findById(req.user.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Claim resources first so gold is up-to-date
    const base = await Base.findOne({ ownerId: user._id });
    await claimResources(user, base?.level || 1);

    if (user.gold < stats.cost) {
      return res.status(400).json({ error: 'Not enough gold', need: stats.cost, have: user.gold });
    }

    user.gold -= stats.cost;
    await user.save();

    // Create unit at base position
    const unit = await Unit.create({
      ownerId: user._id,
      type: unitType,
      currentPos: { x: base.position.x, y: base.position.y },
      health: stats.health,
      attack: stats.attack,
      armor: stats.armor,
      speed: stats.speed,
      sectorId: base.sectorId,
    });

    res.status(201).json({ unit, remainingGold: user.gold });
  } catch (err) {
    console.error('Train error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
