# Strategy Combat — Product Requirements Document (PRD)

| Field | Value |
|-------|-------|
| **Project** | Strategy Combat (Browser-Based Persistent RTS) |
| **Version** | 1.0 |
| **Date** | 2026-03-27 |
| **Stack** | MongoDB · Express · React · Node.js · Socket.io |

---

## 1. Executive Summary

Strategy Combat is a **persistent, browser-based Real-Time Strategy (RTS) game** where players build bases, train military units (Tanks, Planes, Artillery), gather resources passively, and conquer territory on a shared world map. The game world runs **24/7** — units move and resources accrue even when a player is offline.

The system is **server-authoritative**: all combat outcomes, resource calculations, and movement are validated and computed on the server. The client is a thin renderer that cannot cheat.

---

## 2. Goals & Objectives

| # | Goal | Success Metric |
|---|------|----------------|
| G1 | Deliver a playable persistent RTS in the browser | Players can register, build, train, move, and attack |
| G2 | Server-authoritative integrity | Zero client-side game state manipulation possible |
| G3 | Real-time multiplayer via WebSockets | Unit movements visible to nearby players within < 200 ms |
| G4 | Offline progression | Resources and unit movement continue while player is offline |
| G5 | Bandwidth efficiency | Socket.io broadcasts scoped to map sectors, not global |

---

## 3. Target Users

| Persona | Description |
|---------|-------------|
| **Casual Strategist** | Logs in 2–3 times/day, queues builds, checks progress |
| **Active Commander** | Longer sessions, actively moves armies and raids bases |
| **Competitive Player** | Min-maxes unit compositions, exploits attack-armor thresholds |

---

## 4. Core Features

### 4.1 Authentication
- Register with username + password (bcrypt hashed)
- Login returns a JWT (7-day expiry)
- JWT used for both REST API and Socket.io handshake

### 4.2 Base Building
- Each player starts with **one Headquarters** placed randomly on the map
- Bases have a **level**, **health**, and **defensive armor**
- Building queue allows upgrading and constructing structures (Barracks, Factory, Wall)
- Buildings complete over real time (offline-capable)

### 4.3 Unit Training
- Units are trained at the base by spending **Gold**
- Three unit types with distinct roles:

| Unit | Attack | Armor | Speed | Health | Cost |
|------|--------|-------|-------|--------|------|
| **Tank** | 25 | 15 | 2 | 200 | 100g |
| **Plane** | 40 | 5 | 8 | 80 | 200g |
| **Artillery** | 60 | 3 | 1 | 60 | 300g |

### 4.4 Persistent Movement
- Player issues a **move order** → server computes `arrival_time = distance / speed`
- Unit position is **interpolated** on-the-fly: `lerp(start, end, elapsed / total)`
- Movement persists through disconnects — no server tick loop required

### 4.5 Hard-Gate Combat
- **Damage formula**: `damage = Math.max(0, attacker.attack - target.armor)`
- Low-tier units deal **zero damage** to heavily armored structures (e.g., Tank ATK 25 vs Wall ARMOR 100 = 0 damage)
- Combat phases:
  1. **Unit vs Garrison** — Attacker units fight defender's stationed units
  2. **Survivors vs Base** — Remaining attackers damage the base structure
- Loot awarded if base is destroyed

### 4.6 Resource Generation
- Gold and XP accrue **passively** over time
- Computed on-the-fly: `current = lastClaimed + (rate × hoursElapsed)`
- No server tick — just a timestamp comparison on each query
- Rate scales with HQ level

### 4.7 Real-Time Sync (Socket.io)
- **Sector-based broadcasting**: map is divided into 200×200 sectors
- Players only receive events for sectors they can see
- Key events:
  - `unitMoving` — broadcast when a unit starts moving
  - `combatResult` — broadcast after an attack resolves

### 4.8 Fog of War
- Players see their **own sector + adjacent sectors** (configurable range)
- Server enforces fog: events are never sent for invisible sectors
- Client renders a dark overlay on unseen areas

### 4.9 Frontend (Canvas Renderer)
- HTML5 `<canvas>` game map with pan/zoom controls
- Grid-based world rendering
- Real-time unit position interpolation using server timestamps
- HUD overlay: resource bar, unit list, build menu

---

## 5. Out of Scope (v1)

| Feature | Rationale |
|---------|-----------|
| Alliances / Clans | Adds social complexity — defer to v2 |
| Chat system | Not core to RTS mechanics |
| Mobile-native app | Browser-first; responsive later |
| AI opponents (PvE) | Focus is PvP in v1 |
| Map terrain types | Flat grid for v1; terrain modifiers in v2 |

---

## 6. Non-Functional Requirements

| Requirement | Target |
|-------------|--------|
| **Latency** | Socket.io event delivery < 200 ms (same region) |
| **Concurrent users** | Support 100+ simultaneous connections |
| **Data persistence** | MongoDB with indexed queries on `ownerId`, `sectorId` |
| **Security** | Server-authoritative; JWT auth; no client-trusted state |
| **Browser support** | Chrome, Firefox, Edge (latest 2 versions) |

---

## 7. User Flows

### 7.1 New Player Flow
```
Register → Auto-create Base → Enter Game Map → See own base on grid
→ Train first Tank (costs 100g from starting 500g)
→ Move Tank around the map → Discover enemy base → Attack
```

### 7.2 Returning Player Flow
```
Login → Server calculates accrued resources since last visit
→ Finalize any arrived units → Show updated game state
```

### 7.3 Combat Flow
```
Select units → Issue attack command on enemy base
→ Server: resolve garrison fight → resolve base damage
→ Broadcast result to sector → Update UI with outcome + loot
```

---

## 8. Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Cheating via modified client | High | All logic server-side; client is display-only |
| MongoDB write bottleneck under load | Medium | Batch updates; index `sectorId` and `ownerId` |
| Stale unit positions if many units move | Low | Positions are computed lazily on query, not stored per-tick |
| Socket.io memory with many rooms | Medium | Sector rooms are lightweight strings; player leaves on disconnect |
