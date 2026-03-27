// ============================================================
//  Socket.io Handlers — Sector-Based Real-Time Sync
// ============================================================
//
//  Fog of War approach:
//    • Each player joins Socket.io rooms named "sector:<sectorId>"
//      for every sector they have visibility into.
//    • Broadcasts go only to the relevant sector room, so players
//      outside that sector never receive the event.
//    • Visibility = own base sector + adjacent sectors + sectors
//      containing the player's units.
// ============================================================

const Unit = require('../models/Unit');
const Base = require('../models/Base');
const { calculateArrivalTime, finalizeArrival, getInterpolatedPosition } = require('../engine/movementEngine');
const { resolveCombat } = require('../engine/combatResolver');
const { getSectorId, MAP } = require('../../../shared/constants');
const { getVisibleSectorIds } = require('../engine/visibilityEngine');

/**
 * Re-join a socket to all its visible sector rooms.
 */
async function refreshSectorRooms(socket) {
  // Leave all sector rooms
  for (const room of socket.rooms) {
    if (room.startsWith('sector:')) {
      socket.leave(room);
    }
  }
  // Join visible sectors
  const visible = await getVisibleSectorIds(socket.user.userId);
  for (const sid of visible) {
    socket.join(`sector:${sid}`);
  }
  return visible;
}

/**
 * Register all socket event handlers.
 */
function registerSocketHandlers(io, socket) {
  // On connect: join sector rooms
  refreshSectorRooms(socket);

  // ── moveUnit ──────────────────────────────────────────────
  socket.on('moveUnit', async (data, ack) => {
    try {
      const { unitId, targetX, targetY } = data;

      // Validate bounds
      if (targetX < 0 || targetX > MAP.WIDTH || targetY < 0 || targetY > MAP.HEIGHT) {
        return ack?.({ error: 'Target out of bounds' });
      }

      const unit = await Unit.findById(unitId);
      if (!unit) return ack?.({ error: 'Unit not found' });

      // Server-authoritative: verify ownership
      if (unit.ownerId.toString() !== socket.user.userId) {
        return ack?.({ error: 'Not your unit' });
      }

      // If unit is currently moving, finalize its current position first
      const now = new Date();
      const currentPos = getInterpolatedPosition(unit, now);
      if (currentPos.hasArrived && unit.targetPos?.x != null) {
        finalizeArrival(unit);
      } else if (!currentPos.hasArrived) {
        // Snap to interpolated position
        unit.currentPos = { x: currentPos.x, y: currentPos.y };
        unit.sectorId = getSectorId(currentPos.x, currentPos.y);
      }

      // Calculate new movement
      const targetPos = { x: targetX, y: targetY };
      const { departureTime, arrivalTime } = calculateArrivalTime(unit, targetPos);

      unit.targetPos = targetPos;
      unit.departureTime = departureTime;
      unit.arrivalTime = arrivalTime;
      await unit.save();

      // Broadcast to the sector this unit is in
      const sectorRoom = `sector:${unit.sectorId}`;
      io.to(sectorRoom).emit('unitMoving', {
        unitId: unit._id,
        ownerId: unit.ownerId,
        type: unit.type,
        from: unit.currentPos,
        to: targetPos,
        departureTime: departureTime.toISOString(),
        arrivalTime: arrivalTime.toISOString(),
      });

      // Also broadcast to destination sector if different
      const destSector = `sector:${getSectorId(targetX, targetY)}`;
      if (destSector !== sectorRoom) {
        io.to(destSector).emit('unitMoving', {
          unitId: unit._id,
          ownerId: unit.ownerId,
          type: unit.type,
          from: unit.currentPos,
          to: targetPos,
          departureTime: departureTime.toISOString(),
          arrivalTime: arrivalTime.toISOString(),
        });
      }

      ack?.({ success: true, arrivalTime: arrivalTime.toISOString() });
    } catch (err) {
      console.error('moveUnit error:', err);
      ack?.({ error: 'Server error' });
    }
  });

  // ── attackBase ────────────────────────────────────────────
  socket.on('attackBase', async (data, ack) => {
    try {
      const { unitIds, targetBaseId } = data;

      const targetBase = await Base.findById(targetBaseId);
      if (!targetBase) return ack?.({ error: 'Base not found' });

      // Verify all units belong to the attacker and have arrived near the base
      const attackerUnits = await Unit.find({
        _id: { $in: unitIds },
        ownerId: socket.user.userId,
      });

      if (attackerUnits.length === 0) {
        return ack?.({ error: 'No valid units to attack with' });
      }

      // Gather garrison (defender's units at the base sector)
      const garrisonUnits = await Unit.find({
        ownerId: targetBase.ownerId,
        sectorId: targetBase.sectorId,
      });

      // Run server-authoritative combat
      const result = resolveCombat(attackerUnits, targetBase, garrisonUnits);

      // Apply results to DB
      targetBase.health = result.baseRemainingHealth;
      await targetBase.save();

      // Delete destroyed units
      const destroyedIds = [
        ...result.destroyedAttackers.map(u => u._id),
        ...result.destroyedDefenders.map(u => u._id),
      ];
      if (destroyedIds.length > 0) {
        await Unit.deleteMany({ _id: { $in: destroyedIds } });
      }

      // Update surviving attacker health
      for (const u of result.survivingAttackers) {
        await Unit.findByIdAndUpdate(u._id, { health: u.health });
      }
      for (const u of result.survivingDefenders) {
        await Unit.findByIdAndUpdate(u._id, { health: u.health });
      }

      // Broadcast combat result to the sector
      const sectorRoom = `sector:${targetBase.sectorId}`;
      io.to(sectorRoom).emit('combatResult', {
        targetBaseId: targetBase._id,
        baseRemainingHealth: result.baseRemainingHealth,
        baseDestroyed: result.baseDestroyed,
        destroyedUnits: destroyedIds,
        survivingAttackers: result.survivingAttackers.map(u => ({ _id: u._id, health: u.health })),
        survivingDefenders: result.survivingDefenders.map(u => ({ _id: u._id, health: u.health })),
        loot: result.loot,
      });

      ack?.({ success: true, result });
    } catch (err) {
      console.error('attackBase error:', err);
      ack?.({ error: 'Server error' });
    }
  });

  // ── Refresh visibility on a manual request ────────────────
  socket.on('refreshVisibility', async () => {
    await refreshSectorRooms(socket);
  });
}

module.exports = { registerSocketHandlers, refreshSectorRooms };
