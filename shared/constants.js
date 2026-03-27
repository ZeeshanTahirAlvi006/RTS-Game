// ============================================================
//  Strategy Combat — Shared Game Constants
// ============================================================

/** Unit type enum */
const UnitType = Object.freeze({
  TANK: 'Tank',
  PLANE: 'Plane',
  ARTILLERY: 'Artillery',
});

/**
 * Stats per unit type.
 * attack  – raw damage dealt per combat round
 * armor   – damage reduction (Hard-Gate: dmg = max(0, atk - armor))
 * speed   – map-units per second (used for travel time)
 * health  – hit points
 * cost    – gold to train
 */
const UNIT_STATS = Object.freeze({
  [UnitType.TANK]: { attack: 25, armor: 15, speed: 2, health: 200, cost: 100 },
  [UnitType.PLANE]: { attack: 40, armor: 5, speed: 8, health: 80, cost: 200 },
  [UnitType.ARTILLERY]: { attack: 60, armor: 3, speed: 1, health: 60, cost: 300 },
});

/** Building type enum */
const BuildingType = Object.freeze({
  HEADQUARTERS: 'Headquarters',
  BARRACKS: 'Barracks',
  FACTORY: 'Factory',
  WALL: 'Wall',
});

const BUILDING_STATS = Object.freeze({
  [BuildingType.HEADQUARTERS]: { armor: 80, health: 5000, cost: 0, buildTime: 0 },
  [BuildingType.BARRACKS]: { armor: 40, health: 1000, cost: 500, buildTime: 300 }, // 5 mins
  [BuildingType.FACTORY]: { armor: 50, health: 1500, cost: 800, buildTime: 600 },  // 10 mins
  [BuildingType.WALL]: { armor: 100, health: 3000, cost: 300, buildTime: 120 },    // 2 mins
});

/** Upgrade constants per level */
const UPGRADE = Object.freeze({
  HQ_COST_MULTIPLIER: 1.5,
  HQ_TIME_BASE: 300, // seconds
  HQ_TIME_MULTIPLIER: 1.2,
  ARMOR_BONUS_PER_LEVEL: 10,
  HEALTH_BONUS_PER_LEVEL: 500,
});

/** Map & sector configuration */
const MAP = Object.freeze({
  WIDTH: 2000,          // total map units
  HEIGHT: 2000,
  SECTOR_SIZE: 200,     // each sector is 200×200
  get SECTORS_X() { return this.WIDTH / this.SECTOR_SIZE; },
  get SECTORS_Y() { return this.HEIGHT / this.SECTOR_SIZE; },
});

/** Resource generation rates (per hour) */
const RESOURCE_RATES = Object.freeze({
  BASE_GOLD_PER_HOUR: 120,
  GOLD_PER_BASE_LEVEL: 30,   // bonus per HQ level
  XP_PER_HOUR: 10,
});

/** Utility: compute sectorId from world position */
function getSectorId(x, y) {
  const sx = Math.floor(x / MAP.SECTOR_SIZE);
  const sy = Math.floor(y / MAP.SECTOR_SIZE);
  return `${sx}:${sy}`;
}

/** Visibility range: how many sectors away a player can see */
const VISIBILITY_RANGE = 1; // 1 = own sector + adjacent

module.exports = {
  UnitType,
  UNIT_STATS,
  BuildingType,
  BUILDING_STATS,
  UPGRADE,
  MAP,
  RESOURCE_RATES,
  VISIBILITY_RANGE,
  getSectorId,
};
