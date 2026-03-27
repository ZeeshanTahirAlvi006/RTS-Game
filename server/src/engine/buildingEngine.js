// ============================================================
//  Building Engine — Persistent Construction & Upgrades
// ============================================================
//  Buildings are processed lazily. When a player queries
//  their base, we check if any items in the queue are finished.
// ============================================================

const { UPGRADE } = require('../../../shared/constants');

/**
 * Check the building queue and finalize any completed tasks.
 * Mutates the base document if changes were made.
 *
 * @param {Object} base – Mongoose Base document
 * @param {Date} [now] – current timestamp
 * @returns {boolean} – true if the base was modified
 */
function processBuildingQueue(base, now = new Date()) {
  if (!base.buildingQueue || base.buildingQueue.length === 0) return false;

  let modified = false;
  const currentTime = now.getTime();

  // Process the queue (FIFO)
  // The first item is the one currently building
  while (base.buildingQueue.length > 0) {
    const item = base.buildingQueue[0];
    const finish = new Date(item.finishTime).getTime();

    if (currentTime >= finish) {
      // Construction complete!
      const finishedItem = base.buildingQueue.shift();
      modified = true;

      if (finishedItem.buildingType === 'Upgrade') {
        // Handle Base Level Up
        base.level += 1;
        base.defensiveArmor += UPGRADE.ARMOR_BONUS_PER_LEVEL;
        base.maxHealth += UPGRADE.HEALTH_BONUS_PER_LEVEL;
        // Heal some health on upgrade? Maybe just keep current ratio
        base.health += UPGRADE.HEALTH_BONUS_PER_LEVEL; // Simple buff
      } else {
        // Handle construction of other buildings
        if (finishedItem.buildingType === 'Barracks') {
          base.barracksCount += 1;
        } else if (finishedItem.buildingType === 'Factory') {
          base.factoryCount += 1;
        } else if (finishedItem.buildingType === 'Wall') {
          base.wallCount += 1;
          base.defensiveArmor += 20; // Bonus armor per wall
          base.maxHealth += 500;
        }
      }
    } else {
      // First item is not done, so no subsequent ones are either
      break;
    }
  }

  return modified;
}

module.exports = { processBuildingQueue };
