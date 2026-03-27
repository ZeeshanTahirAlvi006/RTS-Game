// ============================================================
//  Resource Engine — On-the-Fly Resource Generation
// ============================================================
//  Resources are NOT ticked. Instead we compute:
//    current = lastClaimed + (rate * hoursElapsed)
//  This is bandwidth-free and works while the player is offline.
// ============================================================

const { RESOURCE_RATES } = require('../../../shared/constants');

/**
 * Calculate a user's current gold and xp WITHOUT writing to the DB.
 *
 * @param {Object} user – User document (needs gold, xp, lastResourceClaim)
 * @param {number} [baseLevel] – HQ level for bonus rate (default 1)
 * @returns {{ gold: number, xp: number, hoursElapsed: number }}
 */
function calculateResources(user, baseLevel = 1) {
  const now = Date.now();
  const last = new Date(user.lastResourceClaim).getTime();
  const hoursElapsed = (now - last) / (1000 * 60 * 60);

  const goldRate = RESOURCE_RATES.BASE_GOLD_PER_HOUR
    + RESOURCE_RATES.GOLD_PER_BASE_LEVEL * (baseLevel - 1);

  const gold = user.gold + goldRate * hoursElapsed;
  const xp = user.xp + RESOURCE_RATES.XP_PER_HOUR * hoursElapsed;

  return {
    gold: Math.floor(gold),
    xp: Math.floor(xp),
    hoursElapsed,
  };
}

/**
 * Claim (flush) accrued resources into the user document and save.
 *
 * @param {Object} user – Mongoose User document (will be saved)
 * @param {number} [baseLevel]
 * @returns {Promise<Object>} saved user
 */
async function claimResources(user, baseLevel = 1) {
  const { gold, xp } = calculateResources(user, baseLevel);

  user.gold = gold;
  user.xp = xp;
  user.lastResourceClaim = new Date();

  return user.save();
}

module.exports = { calculateResources, claimResources };
