// ============================================================
//  Movement Engine — Persistent, Offline-Capable Movement
// ============================================================
//  Units move even when the player is offline.
//  The server stores departureTime + arrivalTime.
//  Any query for "current position" is computed as a lerp.
// ============================================================

const { getSectorId } = require('../../../shared/constants');

/**
 * Euclidean distance between two points.
 */
function distance(a, b) {
  return Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2);
}

/**
 * Calculate departure and arrival timestamps for a unit move.
 *
 * @param {Object} unit      – Unit document (needs currentPos, speed)
 * @param {Object} targetPos – { x, y } destination
 * @returns {{ departureTime: Date, arrivalTime: Date, travelMs: number }}
 */
function calculateArrivalTime(unit, targetPos) {
  const dist = distance(unit.currentPos, targetPos);
  const travelSeconds = dist / unit.speed;
  const travelMs = travelSeconds * 1000;
  const departureTime = new Date();
  const arrivalTime = new Date(departureTime.getTime() + travelMs);

  return { departureTime, arrivalTime, travelMs };
}

/**
 * Get a unit's interpolated position at a given time.
 * If the unit has arrived, returns targetPos.
 * If the unit hasn't departed, returns currentPos.
 *
 * @param {Object} unit – Unit document
 * @param {Date}   [now] – timestamp to evaluate (default: Date.now)
 * @returns {{ x: number, y: number, hasArrived: boolean }}
 */
function getInterpolatedPosition(unit, now = new Date()) {
  // Not moving
  if (!unit.targetPos || !unit.targetPos.x || !unit.departureTime) {
    return { x: unit.currentPos.x, y: unit.currentPos.y, hasArrived: true };
  }

  const departure = new Date(unit.departureTime).getTime();
  const arrival = new Date(unit.arrivalTime).getTime();
  const current = now.getTime();

  // Already arrived
  if (current >= arrival) {
    return { x: unit.targetPos.x, y: unit.targetPos.y, hasArrived: true };
  }

  // Not yet departed (shouldn't normally happen)
  if (current <= departure) {
    return { x: unit.currentPos.x, y: unit.currentPos.y, hasArrived: false };
  }

  // Lerp
  const t = (current - departure) / (arrival - departure);
  const x = unit.currentPos.x + (unit.targetPos.x - unit.currentPos.x) * t;
  const y = unit.currentPos.y + (unit.targetPos.y - unit.currentPos.y) * t;

  return { x, y, hasArrived: false };
}

/**
 * Finalize a unit's arrival: update its currentPos, clear movement fields,
 * and recalculate its sectorId.
 *
 * @param {Object} unit – Mongoose unit document (will be mutated)
 * @returns {Object} the mutated unit
 */
function finalizeArrival(unit) {
  unit.currentPos = { x: unit.targetPos.x, y: unit.targetPos.y };
  unit.targetPos = { x: null, y: null };
  unit.departureTime = null;
  unit.arrivalTime = null;
  unit.sectorId = getSectorId(unit.currentPos.x, unit.currentPos.y);
  return unit;
}

module.exports = { distance, calculateArrivalTime, getInterpolatedPosition, finalizeArrival };
