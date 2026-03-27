const Base = require('../models/Base');
const Unit = require('../models/Unit');
const { getInterpolatedPosition } = require('./movementEngine');
const { getSectorId, MAP, VISIBILITY_RANGE } = require('../../../shared/constants');

/**
 * Add adjacent sectors to a set of sector IDs.
 * @param {Set} set - Set to add sector IDs to
 * @param {string} sectorId - The center sector ID ("x:y")
 */
function addAdjacentSectors(set, sectorId) {
  if (!sectorId) return;
  const [sx, sy] = sectorId.split(':').map(Number);
  const maxSx = Math.floor(MAP.WIDTH / MAP.SECTOR_SIZE) - 1;
  const maxSy = Math.floor(MAP.HEIGHT / MAP.SECTOR_SIZE) - 1;

  for (let dx = -VISIBILITY_RANGE; dx <= VISIBILITY_RANGE; dx++) {
    for (let dy = -VISIBILITY_RANGE; dy <= VISIBILITY_RANGE; dy++) {
      const nx = sx + dx;
      const ny = sy + dy;
      if (nx >= 0 && nx <= maxSx && ny >= 0 && ny <= maxSy) {
        set.add(`${nx}:${ny}`);
      }
    }
  }
}

/**
 * Compute the set of sector IDs a player can see.
 * @param {string} userId - The player ID
 */
async function getVisibleSectorIds(userId) {
  const sectors = new Set();

  // Sectors from bases
  const bases = await Base.find({ ownerId: userId });
  for (const base of bases) {
    addAdjacentSectors(sectors, base.sectorId);
  }

  // Sectors from units
  const units = await Unit.find({ ownerId: userId });
  for (const unit of units) {
    const pos = getInterpolatedPosition(unit);
    const sid = getSectorId(pos.x, pos.y);
    addAdjacentSectors(sectors, sid);
  }

  return Array.from(sectors);
}

module.exports = {
  addAdjacentSectors,
  getVisibleSectorIds
};
