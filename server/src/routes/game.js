const express = require('express');
const { authMiddleware } = require('../middleware/auth');
const User = require('../models/User');
const Base = require('../models/Base');
const Unit = require('../models/Unit');
const { calculateResources, claimResources } = require('../engine/resourceEngine');
const { getInterpolatedPosition, finalizeArrival } = require('../engine/movementEngine');
const { processBuildingQueue } = require('../engine/buildingEngine');
const { UNIT_STATS, BUILDING_STATS, getSectorId, UPGRADE } = require('../../../shared/constants');
const { getVisibleSectorIds } = require('../engine/visibilityEngine');

const router = express.Router();

// All game routes require authentication
router.use(authMiddleware);

// ── Get full game state for the logged-in player ────────────
router.get('/state', async (req, res) => {
  try {
    const userId = req.user.userId;
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // 1. Determine which sectors the player can see
    const visibleSectors = await getVisibleSectorIds(userId);

    // 2. Fetch all bases in those sectors
    const bases = await Base.find({ sectorId: { $in: visibleSectors } });
    const playerBase = bases.find(b => b.ownerId.toString() === userId);

    if (playerBase) {
      const buildingModified = processBuildingQueue(playerBase);
      if (buildingModified) await playerBase.save();
    }

    // 3. Fetch all units in those sectors
    const units = await Unit.find({ sectorId: { $in: visibleSectors } });

    // Compute on-the-fly resources
    const resources = calculateResources(user, playerBase?.level || 1);

    // Interpolate unit positions
    const now = new Date();
    const unitsWithPos = units.map(u => {
      const pos = getInterpolatedPosition(u, now);
      return {
        _id: u._id,
        ownerId: u.ownerId,
        type: u.type,
        position: { x: pos.x, y: pos.y },
        targetPos: u.targetPos,
        departureTime: u.departureTime,
        arrivalTime: u.arrivalTime,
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
      base: playerBase, // Player's primary base for HUD
      visibleBases: bases, // All bases (including enemies) seen by the player
      units: unitsWithPos, // All units seen by the player
      visibleSectors, // List of visible sector IDs for Fog of War rendering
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

// ── Upgrade Base (Add to queue) ──────────────────────────────
router.post('/upgrade-base', async (req, res) => {
  try {
    const userId = req.user.userId;
    const user = await User.findById(userId);
    const base = await Base.findOne({ ownerId: userId });

    if (!base) return res.status(404).json({ error: 'Base not found' });

    // Ensure resources are claimed
    await claimResources(user, base.level);

    // Calculate cost for NEXT level (level -> level+1)
    const nextLevel = base.level + base.buildingQueue.length + 1;
    const upgradeCost = Math.floor(100 * Math.pow(UPGRADE.HQ_COST_MULTIPLIER, nextLevel - 1));

    if (user.gold < upgradeCost) {
      return res.status(400).json({ error: 'Not enough gold', need: upgradeCost, have: user.gold });
    }

    // Calculate time
    const baseSeconds = UPGRADE.HQ_TIME_BASE * Math.pow(UPGRADE.HQ_TIME_MULTIPLIER, nextLevel - 2);
    const buildMs = baseSeconds * 1000;

    // Queue logic: start after the last item in the queue or NOW
    let startTime = new Date();
    if (base.buildingQueue.length > 0) {
      startTime = new Date(base.buildingQueue[base.buildingQueue.length - 1].finishTime);
    }
    const finishTime = new Date(startTime.getTime() + buildMs);

    // Deduct gold
    user.gold -= upgradeCost;
    await user.save();

    // Add to queue
    base.buildingQueue.push({
      buildingType: 'Upgrade',
      startTime,
      finishTime,
    });
    await base.save();

    res.json({
      success: true,
      upgradeTo: base.level + base.buildingQueue.length,
      finishTime: finishTime.toISOString(),
      remainingGold: user.gold,
    });
  } catch (err) {
    console.error('Upgrade error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ── Construct Building (Add to queue) ───────────────────────
router.post('/construct-building', async (req, res) => {
  try {
    const { buildingType } = req.body;
    const stats = BUILDING_STATS[buildingType];
    if (!stats) {
      return res.status(400).json({ error: `Invalid building type: ${buildingType}` });
    }

    const userId = req.user.userId;
    const user = await User.findById(userId);
    const base = await Base.findOne({ ownerId: userId });

    if (!base) return res.status(404).json({ error: 'Base not found' });

    // Claim resources
    await claimResources(user, base.level);

    if (user.gold < stats.cost) {
      return res.status(400).json({ error: 'Not enough gold', need: stats.cost, have: user.gold });
    }

    // Build time logic: finish in BUILD_TIME seconds
    const buildMs = stats.buildTime * 1000;

    // Queue logic: start after the last item in the queue or NOW
    let startTime = new Date();
    if (base.buildingQueue.length > 0) {
      startTime = new Date(base.buildingQueue[base.buildingQueue.length - 1].finishTime);
    }
    const finishTime = new Date(startTime.getTime() + buildMs);

    // Deduct gold
    user.gold -= stats.cost;
    await user.save();

    // Add to queue
    base.buildingQueue.push({
      buildingType,
      startTime,
      finishTime,
    });
    await base.save();

    res.json({
      success: true,
      buildingType,
      finishTime: finishTime.toISOString(),
      remainingGold: user.gold,
    });
  } catch (err) {
    console.error('Construction error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
