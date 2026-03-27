import React, { useState, useEffect } from 'react';
import Auth from './components/Auth';
import GameMap from './components/GameMap';
import HUD from './components/HUD';
import { socket } from './socket';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

const App = () => {
  const [user, setUser] = useState(null);
  const [gameState, setGameState] = useState({ 
    base: null, 
    units: [], 
    user: null, 
    visibleBases: [], 
    visibleSectors: [] 
  });

  const [loading, setLoading] = useState(true);

  // Initialize Socket.io integration
  useEffect(() => {
    // ⚔️  UNIT_MOVING
    socket.on('unitMoving', (data) => {
      setGameState(prev => ({
        ...prev,
        units: prev.units.map(u => 
          u._id === data.unitId 
          ? { 
              ...u, 
              position: data.from, 
              targetPos: data.to, 
              departureTime: data.departureTime, 
              arrivalTime: data.arrivalTime 
            } 
          : u
        )
      }));
    });

    // 🛡️  COMBAT_RESULT
    socket.on('combatResult', (data) => {
      setGameState(prev => {
        const survivors = [...(data.survivingAttackers || []), ...(data.survivingDefenders || [])];
        const updatedUnits = prev.units
          .filter(u => !data.destroyedUnits.includes(u._id))
          .map(u => {
            const survivor = survivors.find(s => s._id === u._id);
            return survivor ? { ...u, health: survivor.health } : u;
          });

        return {
          ...prev,
          base: prev.base?._id === data.targetBaseId 
            ? { ...prev.base, health: data.baseRemainingHealth } 
            : prev.base,
          units: updatedUnits
        };
      });
    });

    return () => {
      socket.off('unitMoving');
      socket.off('combatResult');
    };
  }, []);

  useEffect(() => {
    // Check for existing session on mount
    const storedUser = localStorage.getItem('sc_user');
    const token = localStorage.getItem('sc_token');

    if (storedUser && token) {
      const parsedUser = JSON.parse(storedUser);
      setUser(parsedUser);
      socket.connect(token);
      fetchGameState(token);
    } else {
      setLoading(false);
    }
  }, []);

  const fetchGameState = async (token) => {
    const activeToken = token || localStorage.getItem('sc_token');
    if (!activeToken) return;

    try {
      const resp = await fetch(`${API_URL}/game/state`, {
        headers: {
          'Authorization': `Bearer ${activeToken}`
        }
      });
      if (resp.ok) {
        const data = await resp.json();
        setGameState(data);
      }
    } catch (err) {
      console.error('Failed to fetch game state:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleTrainUnit = async (unitType) => {
    const token = localStorage.getItem('sc_token');
    if (!token) throw new Error('Not authenticated');

    const resp = await fetch(`${API_URL}/game/train`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ unitType })
    });

    if (!resp.ok) {
      const err = await resp.json();
      throw new Error(err.error || 'Training failed');
    }

    // Refresh state after successful training
    await fetchGameState(token);
  };

  const handleLogin = (data) => {
    const loggedInUser = {
      id: data.userId,
      username: data.username
    };
    setUser(loggedInUser);
    socket.connect(data.token);
    fetchGameState(data.token);
  };

  const logout = () => {
    socket.disconnect();
    localStorage.removeItem('sc_token');
    localStorage.removeItem('sc_user');
    setUser(null);
    setGameState({ base: null, units: [], user: null });
  };

  const handleMoveUnit = (unitId, targetX, targetY) => {
    socket.emit('moveUnit', { unitId, targetX, targetY }, (ack) => {
      if (ack.error) {
        console.error('Failed to move unit:', ack.error);
      }
    });
  };

  const handleAttackBase = (unitIds, targetBaseId) => {
    socket.emit('attackBase', { unitIds, targetBaseId }, (ack) => {
      if (ack.error) {
        console.error('Combat failed:', ack.error);
        alert(`Engagement error: ${ack.error}`);
      } else {
        console.log('Combat result:', ack.result);
      }
    });
  };
 
  const handleUpgradeBase = async () => {
    const token = localStorage.getItem('sc_token');
    if (!token) throw new Error('Not authenticated');

    const resp = await fetch(`${API_URL}/game/upgrade-base`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      }
    });

    if (!resp.ok) {
      const err = await resp.json();
      throw new Error(err.error || 'Upgrade failed');
    }
    return fetchGameState(token);
  };

  const handleConstructBuilding = async (buildingType) => {
    const token = localStorage.getItem('sc_token');
    if (!token) throw new Error('Not authenticated');

    const resp = await fetch(`${API_URL}/game/construct-building`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ buildingType })
    });

    if (!resp.ok) {
      const err = await resp.json();
      throw new Error(err.error || 'Construction failed');
    }
    return fetchGameState(token);
  };

  if (loading) return (
    <div className="auth-container">
      <div className="loading">Initializing combat systems...</div>
    </div>
  );

  return (
    <div className="app-container">
      {!user ? (
        <Auth onLogin={handleLogin} />
      ) : (
        <div className="game-screen">
          <header className="game-header">
            <div>Strategy Combat</div>
            <div>Welcome, {user.username}!</div>
            <button onClick={logout}>Logout</button>
          </header>
          <div className="game-viewport">
            <GameMap 
              units={gameState.units} 
              base={gameState.base} 
              visibleBases={gameState.visibleBases}
              visibleSectors={gameState.visibleSectors}
              user={gameState.user}
              onMoveUnit={handleMoveUnit}
              onAttackBase={handleAttackBase}
            />

            <HUD 
              user={gameState.user || { gold: 0, xp: 0 }} 
              base={gameState.base}
              onTrainUnit={handleTrainUnit}
              onUpgradeBase={handleUpgradeBase}
              onConstructBuilding={handleConstructBuilding}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
