# Strategy Combat — System Design Document

| Field | Value |
|-------|-------|
| **Project** | Strategy Combat |
| **Version** | 1.0 |
| **Date** | 2026-03-27 |

---

## 1. High-Level Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                        CLIENT (Browser)                          │
│  ┌──────────┐  ┌──────────────┐  ┌──────────┐  ┌─────────────┐  │
│  │  Auth UI │  │ GameMap.jsx  │  │  HUD.jsx │  │ useSocket() │  │
│  │ (Login/  │  │ (Canvas      │  │ (Panels, │  │ (Socket.io  │  │
│  │ Register)│  │  Renderer)   │  │  Menus)  │  │  Client)    │  │
│  └────┬─────┘  └──────┬───────┘  └────┬─────┘  └──────┬──────┘  │
│       │               │               │               │          │
│       └───────────────┼───────────────┘               │          │
│              REST API (fetch)                  WebSocket          │
└──────────────┬────────────────────────────────────┬──────────────┘
               │                                    │
               ▼                                    ▼
┌──────────────────────────────────────────────────────────────────┐
│                    SERVER (Node.js + Express)                     │
│  ┌──────────────┐  ┌─────────────────┐  ┌────────────────────┐  │
│  │  REST Routes  │  │  Socket.io      │  │   Game Engine      │  │
│  │  /api/auth/*  │  │  Server         │  │  ┌──────────────┐  │  │
│  │  /api/game/*  │  │  ┌───────────┐  │  │  │ combatResolver│  │  │
│  │               │  │  │ Sector    │  │  │  │ movementEngine│  │  │
│  │  Auth MW ─────┤  │  │ Rooms     │  │  │  │ resourceEngine│  │  │
│  │  (JWT verify) │  │  └───────────┘  │  │  └──────────────┘  │  │
│  └───────┬───────┘  └────────┬────────┘  └─────────┬──────────┘  │
│          │                   │                     │              │
│          └───────────────────┼─────────────────────┘              │
│                              │                                    │
│                     Mongoose ODM                                  │
└──────────────────────────────┬───────────────────────────────────┘
                               │
                               ▼
                    ┌─────────────────────┐
                    │      MongoDB        │
                    │  ┌───────────────┐  │
                    │  │ users         │  │
                    │  │ bases         │  │
                    │  │ units         │  │
                    │  └───────────────┘  │
                    └─────────────────────┘
```

---

## 2. Directory Structure

```
strategy-combat-clone/
├── PRD.md
├── SystemDesign.md
├── .gitignore
│
├── shared/                     # Code shared between server & client
│   └── constants.js            # Unit stats, map config, resource rates
│
├── server/
│   ├── package.json
│   └── src/
│       ├── index.js            # Express + Socket.io entry point
│       ├── middleware/
│       │   └── auth.js         # JWT verification (REST + Socket)
│       ├── models/
│       │   ├── User.js         # Mongoose: auth + resources
│       │   ├── Base.js         # Mongoose: base + buildings
│       │   └── Unit.js         # Mongoose: unit + movement
│       ├── engine/
│       │   ├── combatResolver.js   # Hard-gate damage system
│       │   ├── movementEngine.js   # Persistent movement + lerp
│       │   └── resourceEngine.js   # On-the-fly resource calc
│       ├── routes/
│       │   ├── auth.js         # Register / Login
│       │   └── game.js         # Game state / Train / Build
│       └── socket/
│           └── handlers.js     # moveUnit, attackBase, sector rooms
│
└── client/
    ├── package.json
    ├── vite.config.js
    ├── index.html
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── index.css
        ├── hooks/
        │   └── useSocket.js
        └── components/
            ├── GameMap.jsx     # Canvas renderer
            └── HUD.jsx         # Resource bar, build menu
```

---

## 3. Database Schema Design

### 3.1 `users` Collection

| Field | Type | Notes |
|-------|------|-------|
| `_id` | ObjectId | Auto-generated |
| `username` | String | Unique, 3–24 chars |
| `passwordHash` | String | bcrypt, 10 rounds |
| `gold` | Number | Default: 500 |
| `xp` | Number | Default: 0 |
| `lastResourceClaim` | Date | Timestamp of last claim |
| `createdAt` | Date | Mongoose timestamps |

### 3.2 `bases` Collection

| Field | Type | Notes |
|-------|------|-------|
| `_id` | ObjectId | Auto-generated |
| `ownerId` | ObjectId → User | Indexed |
| `position.x` | Number | World X coordinate |
| `position.y` | Number | World Y coordinate |
| `level` | Number | Default: 1 |
| `defensiveArmor` | Number | Default: 80 |
| `health` | Number | Default: 5000 |
| `maxHealth` | Number | Default: 5000 |
| `buildingQueue[]` | Array | `{ buildingType, startTime, finishTime }` |
| `sectorId` | String | e.g. `"3:7"` — Indexed |

### 3.3 `units` Collection

| Field | Type | Notes |
|-------|------|-------|
| `_id` | ObjectId | Auto-generated |
| `ownerId` | ObjectId → User | Indexed |
| `type` | String | `Tank` / `Plane` / `Artillery` |
| `currentPos.x/y` | Number | Last confirmed position |
| `targetPos.x/y` | Number | Destination (null if idle) |
| `departureTime` | Date | When movement started |
| `arrivalTime` | Date | When movement ends |
| `health` | Number | Current HP |
| `attack` | Number | Damage per round |
| `armor` | Number | Damage reduction |
| `speed` | Number | Map-units per second |
| `sectorId` | String | Current sector — Indexed |

### Index Strategy
```
users:  unique(username)
bases:  index(ownerId), index(sectorId)
units:  index(ownerId), index(sectorId)
```

---

## 4. Core Algorithms

### 4.1 Hard-Gate Combat

```
damage = Math.max(0, attacker.attack - target.armor)
```

| Attacker | Target | ATK | ARM | Damage |
|----------|--------|-----|-----|--------|
| Tank (25) | Wall (100) | 25 | 100 | **0** ← Blocked |
| Artillery (60) | Wall (100) | 60 | 100 | **0** ← Blocked |
| Artillery (60) | Barracks (40) | 60 | 40 | **20** |
| Plane (40) | Tank (15) | 40 | 15 | **25** |

**Design intent**: Players must tech up (build Factories → train Artillery) before they can damage high-armor structures. Low-tier zerging is unviable.

### 4.2 Persistent Movement

```
travel_time = distance(A, B) / unit.speed
arrival_time = departure_time + travel_time

At any point in time:
  t = (now - departure) / (arrival - departure)     // 0..1
  position = lerp(start, end, clamp(t, 0, 1))
```

- **No tick loop** — position is computed lazily on query
- Works while player is offline
- On arrival, `currentPos` is flushed to `targetPos` and movement fields are cleared

### 4.3 On-the-Fly Resources

```
gold = last_claimed_gold + (gold_rate × hours_since_last_claim)
gold_rate = BASE_RATE + (LEVEL_BONUS × (hq_level - 1))
```

- Never stored per-tick
- `claimResources()` writes the snapshot and resets the timestamp

---

## 5. Real-Time Communication Design

### 5.1 Spatial Partitioning

The 2000×2000 map is divided into **100 sectors** (10×10 grid, each 200×200 units).

```
Sector ID = "${Math.floor(x / 200)}:${Math.floor(y / 200)}"
Example: position (450, 130) → sector "2:0"
```

### 5.2 Socket.io Room Strategy

Each sector maps to a Socket.io room: `sector:2:0`.

```
On connect:
  1. Query player's bases → find sector IDs
  2. Query player's units → find sector IDs
  3. For each sector, add adjacent sectors (range = 1)
  4. socket.join("sector:X:Y") for each visible sector

On moveUnit:
  io.to("sector:" + unit.sectorId).emit("unitMoving", {...})
```

Players **only receive events for rooms they've joined** → automatic fog of war at the network level.

### 5.3 Event Catalog

| Event | Direction | Payload |
|-------|-----------|---------|
| `moveUnit` | Client → Server | `{ unitId, targetX, targetY }` |
| `unitMoving` | Server → Sector | `{ unitId, ownerId, type, from, to, departureTime, arrivalTime }` |
| `attackBase` | Client → Server | `{ unitIds[], targetBaseId }` |
| `combatResult` | Server → Sector | `{ targetBaseId, baseRemainingHealth, baseDestroyed, destroyedUnits[], loot }` |
| `refreshVisibility` | Client → Server | *(none)* |

---

## 6. Security Model

### 6.1 Server-Authoritative Principle

> **The client NEVER tells the server the result of an action.**
> The client sends an **intent** (`moveUnit`, `attackBase`); the server **validates ownership, computes the outcome, and persists the result.**

### 6.2 Threat Mitigations

| Threat | Mitigation |
|--------|------------|
| Fake damage values | Client never sends damage — server computes via `resolveCombat()` |
| Move unit to impossible position | Server validates bounds and ownership before accepting |
| Replay attacks | JWT with 7-day expiry; each action re-validates from DB |
| Sniffing fog-of-war data | Events only broadcast to sector rooms the player has joined |
| Gold manipulation | Gold is computed server-side from `lastResourceClaim` timestamp; client cannot set it |

---

## 7. API Design

### 7.1 REST Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` | No | Create account + starter base |
| POST | `/api/auth/login` | No | Returns JWT |
| GET | `/api/game/state` | Yes | Full player state (base, units, resources) |
| POST | `/api/game/claim-resources` | Yes | Flush accrued gold/xp |
| POST | `/api/game/train` | Yes | Train a new unit (deducts gold) |
| GET | `/api/health` | No | Server health check |

### 7.2 Auth Flow

```
Client                          Server
  │                               │
  ├─ POST /api/auth/login ───────►│
  │  { username, password }       │
  │                               ├─ bcrypt.compare()
  │◄─ { token, userId } ─────────┤
  │                               │
  ├─ Socket.io connect ──────────►│
  │  auth: { token }              │
  │                               ├─ jwt.verify()
  │◄─ connection established ─────┤
```

---

## 8. Frontend Rendering Pipeline

### 8.1 Canvas Render Loop

```
requestAnimationFrame loop:
  1. Clear canvas
  2. Apply camera transform (pan + zoom)
  3. Draw grid lines
  4. Draw fog of war overlay (dark sectors)
  5. For each visible base: draw base sprite
  6. For each visible unit:
     a. Compute interpolated position from server timestamps
     b. Draw unit at computed (x, y)
  7. Draw selection highlights
  8. Draw HUD overlay
```

### 8.2 Camera Controls

| Input | Action |
|-------|--------|
| Mouse drag | Pan the camera |
| Scroll wheel | Zoom in/out |
| Click on unit | Select unit |
| Right-click on map | Move selected unit (sends `moveUnit` to server) |

---

## 9. Scalability Considerations

| Dimension | Current Design | Future Scale-Up |
|-----------|---------------|-----------------|
| **DB reads** | Direct Mongoose queries | Add Redis cache for hot data (unit positions, resources) |
| **Socket broadcasts** | Sector rooms (~100 rooms) | Shard Socket.io across processes with Redis adapter |
| **Movement processing** | Lazy interpolation (no tick) | Remains efficient — O(1) per position query |
| **Combat** | Synchronous in-handler | Move to a job queue (Bull/BullMQ) for large battles |
| **Map size** | 2000×2000 (100 sectors) | Increase map; sectors scale linearly |

---

## 10. Technology Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Language | **JavaScript** | Simplicity, shared code between client/server |
| Frontend framework | **React + Vite** | Fast HMR, great dev experience |
| Rendering | **HTML5 Canvas** | Full control for game rendering; no DOM overhead |
| Real-time transport | **Socket.io** | Automatic reconnection, room abstraction, fallback |
| Database | **MongoDB + Mongoose** | Flexible schema for game entities; fast reads |
| Auth | **JWT + bcrypt** | Stateless auth, socket-compatible |
| Movement model | **Timestamp-based lerp** | No server tick; offline-compatible; bandwidth-free |
