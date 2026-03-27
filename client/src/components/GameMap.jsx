import React, { useRef, useEffect, useState } from 'react';

const GameMap = ({ units = [], base = null, visibleBases = [], visibleSectors = [], user = null, onMoveUnit, onAttackBase }) => {
  const canvasRef = useRef(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [lastMousePos, setLastMousePos] = useState({ x: 0, y: 0 });
  const [selectedUnitIds, setSelectedUnitIds] = useState([]);

  const MAP_SIZE = 2000;
  const GRID_SIZE = 50;
  const SECTOR_SIZE = 200;

  // Initial center on player's base
  useEffect(() => {
    if (base && offset.x === 0 && offset.y === 0) {
      const canvas = canvasRef.current;
      if (canvas) {
        setOffset({
          x: (canvas.width / 2) - base.position.x,
          y: (canvas.height / 2) - base.position.y
        });
      }
    }
  }, [base]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    let animationFrameId;

    const render = () => {
      const now = Date.now();
      
      // Clear
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw Grid
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      
      const startX = (offset.x % GRID_SIZE);
      const startY = (offset.y % GRID_SIZE);

      ctx.beginPath();
      for (let x = startX; x < canvas.width; x += GRID_SIZE) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
      }
      for (let y = startY; y < canvas.height; y += GRID_SIZE) {
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
      }
      ctx.stroke();

      // Draw Fog of War
      // We divide the map into sectors and darken those not in visibleSectors
      const totalSectorsX = MAP_SIZE / SECTOR_SIZE;
      const totalSectorsY = MAP_SIZE / SECTOR_SIZE;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)'; // Level of darkness for fog
      for (let sx = 0; sx < totalSectorsX; sx++) {
        for (let sy = 0; sy < totalSectorsY; sy++) {
          const sid = `${sx}:${sy}`;
          if (!visibleSectors.includes(sid)) {
            const vx = sx * SECTOR_SIZE + offset.x;
            const vy = sy * SECTOR_SIZE + offset.y;
            
            // Only draw if visible on canvas
            if (vx + SECTOR_SIZE > 0 && vx < canvas.width && vy + SECTOR_SIZE > 0 && vy < canvas.height) {
              ctx.fillRect(vx, vy, SECTOR_SIZE, SECTOR_SIZE);
            }
          }
        }
      }

      // Draw Visible Bases
      visibleBases.forEach(b => {
        const bx = b.position.x + offset.x;
        const by = b.position.y + offset.y;
        const isPlayerBase = b.ownerId === user?._id;
        
        // Base Shadow/Glow
        ctx.shadowBlur = 15;
        ctx.shadowColor = isPlayerBase ? 'rgba(59, 130, 246, 0.5)' : 'rgba(239, 68, 68, 0.5)';
        
        ctx.fillStyle = isPlayerBase ? '#3b82f6' : '#ef4444';
        ctx.fillRect(bx - 25, by - 25, 50, 50);
        
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx - 25, by - 25, 50, 50);
        
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 12px Rajdhani';
        ctx.textAlign = 'center';
        ctx.fillText('LVL ' + b.level + (isPlayerBase ? ' (HQ)' : ''), bx, by + 5);
      });

      // Draw Units
      units.forEach(unit => {
        let ux = unit.position.x;
        let uy = unit.position.y;
        let isMoving = false;

        // Interpolation logic
        if (unit.targetPos && unit.targetPos.x != null && unit.departureTime && unit.arrivalTime) {
          const start = new Date(unit.departureTime).getTime();
          const end = new Date(unit.arrivalTime).getTime();
          
          if (now < end) {
            isMoving = true;
            const t = Math.max(0, Math.min(1, (now - start) / (end - start)));
            ux = unit.position.x + (unit.targetPos.x - unit.position.x) * t;
            uy = unit.position.y + (unit.targetPos.y - unit.position.y) * t;
          } else {
            ux = unit.targetPos.x;
            uy = unit.targetPos.y;
          }
        }

        const screenX = ux + offset.x;
        const screenY = uy + offset.y;

        // Only draw if on screen
        if (screenX + 20 < 0 || screenX - 20 > canvas.width || screenY + 20 < 0 || screenY - 20 > canvas.height) {
          return;
        }

        // Draw Movement Path if selected
        if (selectedUnitIds.includes(unit._id) && unit.targetPos && isMoving) {
          ctx.setLineDash([5, 5]);
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.3)';
          ctx.beginPath();
          ctx.moveTo(screenX, screenY);
          ctx.lineTo(unit.targetPos.x + offset.x, unit.targetPos.y + offset.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        
        // Unit Glow
        const isSelected = selectedUnitIds.includes(unit._id);
        ctx.shadowBlur = isSelected ? 20 : 10;
        ctx.shadowColor = unit.ownerId === user?._id ? 'rgba(59, 130, 246, 0.5)' : 'rgba(239, 68, 68, 0.5)';
        
        ctx.fillStyle = unit.ownerId === user?._id ? '#3b82f6' : '#ef4444';
        ctx.beginPath();
        ctx.arc(screenX, screenY, 12, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.shadowBlur = 0;
        ctx.strokeStyle = isSelected ? '#fbbf24' : '#f8fafc';
        ctx.lineWidth = isSelected ? 3 : 1.5;
        ctx.stroke();

        // Label
        ctx.fillStyle = '#f8fafc';
        ctx.font = '10px Rajdhani';
        ctx.textAlign = 'center';
        ctx.fillText(unit.type, screenX, screenY + 25);
      });

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [units, base, visibleBases, visibleSectors, offset, selectedUnitIds, user]);


  // Handle resize
  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      if (canvas && canvas.parentElement) {
        canvas.width = canvas.parentElement.clientWidth;
        canvas.height = canvas.parentElement.clientHeight;
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize();

    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleMouseDown = (e) => {
    if (e.button === 0) { // Left click
      setIsDragging(true);
      setLastMousePos({ x: e.clientX, y: e.clientY });

      // Selection logic
      const canvas = canvasRef.current;
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left - offset.x;
      const mouseY = e.clientY - rect.top - offset.y;

      const clickedUnit = units.find(u => {
        const dist = Math.sqrt((u.position.x - mouseX) ** 2 + (u.position.y - mouseY) ** 2);
        return dist < 20;
      });
      
      if (clickedUnit && clickedUnit.ownerId === user?._id) {
        if (e.shiftKey) {
          setSelectedUnitIds(prev => 
            prev.includes(clickedUnit._id) 
            ? prev.filter(id => id !== clickedUnit._id) 
            : [...prev, clickedUnit._id]
          );
        } else {
          setSelectedUnitIds([clickedUnit._id]);
        }
      } else if (!e.shiftKey) {
        setSelectedUnitIds([]);
      }
    }
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    const dx = e.clientX - lastMousePos.x;
    const dy = e.clientY - lastMousePos.y;
    setOffset(prev => ({ x: prev.x + dx, y: prev.y + dy }));
    setLastMousePos({ x: e.clientX, y: e.clientY });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleContextMenu = (e) => {
    e.preventDefault();
    if (selectedUnitIds.length > 0) {
      const canvas = canvasRef.current;
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left - offset.x;
      const mouseY = e.clientY - rect.top - offset.y;
      
      // Check if clicking on an enemy base
      const clickedBase = visibleBases.find(b => {
        const bx = b.position.x;
        const by = b.position.y;
        return mouseX > bx - 25 && mouseX < bx + 25 && mouseY > by - 25 && mouseY < by + 25;
      });
      
      if (clickedBase && clickedBase.ownerId !== user?._id) {
        // Issue attack command
        onAttackBase(selectedUnitIds, clickedBase._id);
      } else {
        // Standard move for all selected units
        const targetX = Math.round(mouseX);
        const targetY = Math.round(mouseY);
        // If multiple units, we could spread them out, but for now they'll all go to the same point
        selectedUnitIds.forEach(id => onMoveUnit(id, targetX, targetY));
      }
    }
  };

  return (
    <div 
      className="game-map-container"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onContextMenu={handleContextMenu}
    >
      <div className="game-info-overlay">
        <div className="game-info-item">Gold: <span>{user?.gold || 0}</span></div>
        <div className="game-info-item">XP: <span>{user?.xp || 0}</span></div>
        {selectedUnitIds.length > 0 && <div className="game-info-item status">{selectedUnitIds.length} Unit(s) Selected - Right click to move/attack</div>}
      </div>
      <canvas ref={canvasRef} />
    </div>
  );
};

export default GameMap;
