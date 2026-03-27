// ============================================================
//  Combat Resolver — Hard-Gate Damage System
// ============================================================
//
//  Core rule:  damage = Math.max(0, attacker.attack - target.armor)
//  This means low-tier units literally do ZERO damage to heavily
//  armored structures / units, enforcing a tech-gate.
// ============================================================

/**
 * Resolve a combat engagement between attacking units and a defender base.
 *
 * @param {Array}  attackerUnits  – array of Unit documents (attacking)
 * @param {Object} defenderBase   – the Base document being attacked
 * @param {Array}  [defenderUnits] – optional garrison units at the base
 * @returns {Object} result
 *   { baseRemainingHealth, destroyedAttackers[], survivingAttackers[],
 *     destroyedDefenders[], survivingDefenders[], loot }
 */
function resolveCombat(attackerUnits, defenderBase, defenderUnits = []) {
  const destroyedAttackers = [];
  const destroyedDefenders = [];

  // --- Phase 1: Garrison units fight attackers (unit vs unit) ---------------
  const attackerPool = [...attackerUnits];
  const defenderPool = [...defenderUnits];

  // Simple round-robin until one side is wiped out
  let round = 0;
  const MAX_ROUNDS = 50; // safety cap

  while (attackerPool.length > 0 && defenderPool.length > 0 && round < MAX_ROUNDS) {
    round++;

    // Each attacker hits a random defender
    for (const atk of attackerPool) {
      if (defenderPool.length === 0) break;
      const target = defenderPool[0]; // focus-fire front unit
      const dmg = Math.max(0, atk.attack - target.armor);
      target.health -= dmg;
    }

    // Each defender hits a random attacker
    for (const def of defenderPool) {
      if (attackerPool.length === 0) break;
      const target = attackerPool[0];
      const dmg = Math.max(0, def.attack - target.armor);
      target.health -= dmg;
    }

    // Remove dead units
    for (let i = defenderPool.length - 1; i >= 0; i--) {
      if (defenderPool[i].health <= 0) {
        destroyedDefenders.push(defenderPool.splice(i, 1)[0]);
      }
    }
    for (let i = attackerPool.length - 1; i >= 0; i--) {
      if (attackerPool[i].health <= 0) {
        destroyedAttackers.push(attackerPool.splice(i, 1)[0]);
      }
    }
  }

  // --- Phase 2: Surviving attackers hit the base structure ------------------
  let baseHp = defenderBase.health;
  const baseArmor = defenderBase.defensiveArmor;

  for (const atk of attackerPool) {
    const dmg = Math.max(0, atk.attack - baseArmor);
    baseHp -= dmg;
  }

  baseHp = Math.max(0, baseHp);

  // --- Loot: if base is destroyed, attacker steals gold ---------------------
  const baseDestroyed = baseHp <= 0;
  const loot = baseDestroyed ? 500 * defenderBase.level : 0;

  return {
    baseRemainingHealth: baseHp,
    baseDestroyed,
    destroyedAttackers,
    survivingAttackers: attackerPool,
    destroyedDefenders,
    survivingDefenders: defenderPool,
    loot,
  };
}

module.exports = { resolveCombat };
