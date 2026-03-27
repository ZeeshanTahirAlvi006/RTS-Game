import React, { useState } from 'react';

const UNIT_TYPES = [
  { type: 'Tank', cost: 100, atk: 25, arm: 15, spd: 2 },
  { type: 'Plane', cost: 200, atk: 40, arm: 5, spd: 8 },
  { type: 'Artillery', cost: 300, atk: 60, arm: 3, spd: 1 },
];

const BUILDING_TYPES = [
  { type: 'Barracks', cost: 500, desc: 'Train infantry-based units' },
  { type: 'Factory', cost: 800, desc: 'Advanced unit manufacturing' },
  { type: 'Wall', cost: 300, desc: 'Increase base armor & health' },
];

const HUD = ({ user, base, onTrainUnit, onUpgradeBase, onConstructBuilding }) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastAction, setLastAction] = useState(null);

  const handleTrain = async (unitType) => {
    if (user.gold < unitType.cost) return;
    
    setIsProcessing(true);
    setLastAction(`Training ${unitType.type}...`);
    
    try {
      await onTrainUnit(unitType.type);
      setLastAction(`Deployed ${unitType.type}!`);
      setTimeout(() => setLastAction(null), 3000);
    } catch (err) {
      setLastAction(`Error: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUpgrade = async () => {
    setIsProcessing(true);
    setLastAction('Staging HQ upgrade...');
    try {
      await onUpgradeBase();
      setLastAction('HQ Upgrade Queued!');
      setTimeout(() => setLastAction(null), 3000);
    } catch (err) {
      setLastAction(`Error: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConstruct = async (type) => {
    setIsProcessing(true);
    setLastAction(`Constructing ${type}...`);
    try {
      await onConstructBuilding(type);
      setLastAction(`${type} Queued!`);
      setTimeout(() => setLastAction(null), 3000);
    } catch (err) {
      setLastAction(`Error: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <aside className="game-hud">
      <header className="hud-header">
        <h2>Command Center</h2>
      </header>

      <div className="hud-content">
        <section>
          <span className="hud-section-title">Unit Training</span>
          <div className="training-grid">
            {UNIT_TYPES.map((unit) => (
              <div 
                key={unit.type} 
                className={`item-card ${user.gold < unit.cost ? 'disabled' : ''}`}
                onClick={() => !isProcessing && handleTrain(unit)}
              >
                <div className="unit-card-header">
                  <span className="unit-name">{unit.type}</span>
                  <span className="unit-cost">{unit.cost}G</span>
                </div>
                
                <div className="unit-stats">
                  <div className="stat-item">
                    <span className="stat-label">ATK</span>
                    <span className="stat-value">{unit.atk}</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">ARM</span>
                    <span className="stat-value">{unit.arm}</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">SPD</span>
                    <span className="stat-value">{unit.spd}</span>
                  </div>
                </div>

                <button 
                  className="action-btn"
                  disabled={isProcessing || user.gold < unit.cost}
                >
                  {isProcessing ? 'Processing...' : 'Train Unit'}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <span className="hud-section-title">Base Construction</span>
            <span style={{ fontSize: '0.75rem', color: '#3b82f6', fontWeight: 'bold' }}>HQ LVL {base?.level || 1}</span>
          </div>
          
          {base?.buildingQueue?.length > 0 && (
            <div className="building-queue" style={{ marginBottom: '1rem', border: '1px dashed #334155', padding: '0.75rem', borderRadius: '0.5rem', background: 'rgba(59, 130, 246, 0.05)' }}>
              <span className="hud-section-title" style={{ fontSize: '0.65rem' }}>Active Queue</span>
              {base.buildingQueue.map((item, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', marginTop: '0.25rem' }}>
                  <span>{item.buildingType}</span>
                  <span style={{ color: '#94a3b8' }}>{new Date(item.finishTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              ))}
            </div>
          )}

          <div className="construction-grid">
            <div 
              className="item-card upgrade-card"
              onClick={() => !isProcessing && handleUpgrade()}
            >
              <div className="item-card-header">
                <span className="unit-name">Upgrade HQ</span>
                <span className="unit-cost">Level Up</span>
              </div>
              <p className="item-desc">Increase HP, Armor, and Resource Rates</p>
              <button disabled={isProcessing} className="action-btn">Upgrade</button>
            </div>

            {BUILDING_TYPES.map((b) => (
              <div 
                key={b.type} 
                className={`item-card ${user.gold < b.cost ? 'disabled' : ''}`}
                onClick={() => !isProcessing && handleConstruct(b.type)}
              >
                <div className="item-card-header">
                  <span className="unit-name">{b.type}</span>
                  <span className="unit-cost">{b.cost}G</span>
                </div>
                <p className="item-desc">{b.desc}</p>
                <button 
                  className="action-btn"
                  disabled={isProcessing || user.gold < b.cost}
                >
                  {isProcessing ? 'Processing...' : 'Build'}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      <footer className="hud-footer">
        <div className="status-bar">
          <span>{lastAction || 'Ready for orders'}</span>
          {isProcessing && <div className="loading-spinner"></div>}
        </div>
      </footer>
    </aside>
  );
};

export default HUD;
