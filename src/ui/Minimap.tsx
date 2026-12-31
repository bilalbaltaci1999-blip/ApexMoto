import {useEffect, useRef} from 'react';
import {WORLD_CONFIG} from '../config/GameConfig';
import type {TrafficDot} from '../traffic/TrafficManager';

interface MinimapProps {
  posX: number;
  posZ: number;
  heading: number;
  trafficDots: TrafficDot[];
}

export function Minimap({posX, posZ, heading, trafficDots}: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const half = size / 2;
    const scale = 0.56; // px per meter (~107m radius visible)
    const chunk = WORLD_CONFIG.chunkSize;
    const roadW = WORLD_CONFIG.roadWidth * scale;

    ctx.clearRect(0, 0, size, size);

    // Background city ground
    ctx.fillStyle = '#141c26';
    ctx.fillRect(0, 0, size, size);

    // Draw north-up grid roads around player
    ctx.fillStyle = '#2d3748';
    const baseCx = Math.floor((posX + chunk / 2) / chunk);
    const baseCz = Math.floor((posZ + chunk / 2) / chunk);

    for (let i = -2; i <= 2; i++) {
      const roadX = (baseCx + i) * chunk;
      const sx = half + (roadX - posX) * scale;
      ctx.fillRect(sx - roadW / 2, 0, roadW, size);

      const roadZ = (baseCz + i) * chunk;
      const sy = half + (roadZ - posZ) * scale;
      ctx.fillRect(0, sy - roadW / 2, size, roadW);
    }

    // Centerlines
    ctx.strokeStyle = 'rgba(230, 180, 60, 0.35)';
    ctx.lineWidth = 1;
    for (let i = -2; i <= 2; i++) {
      const sx = half + ((baseCx + i) * chunk - posX) * scale;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, size);
      ctx.stroke();

      const sy = half + ((baseCz + i) * chunk - posZ) * scale;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(size, sy);
      ctx.stroke();
    }

    // Traffic dots
    ctx.fillStyle = '#94a3b8';
    for (let i = 0; i < trafficDots.length; i++) {
      const t = trafficDots[i];
      const dx = half + (t.x - posX) * scale;
      const dy = half + (t.z - posZ) * scale;
      if (dx < 2 || dx > size - 2 || dy < 2 || dy > size - 2) continue;
      ctx.beginPath();
      ctx.arc(dx, dy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player directional arrow (heading 0 faces +Z = down on north-up map)
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-heading);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(-4.5, -5);
    ctx.lineTo(0, -2.5);
    ctx.lineTo(4.5, -5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [posX, posZ, heading, trafficDots]);

  return (
    <div className="mt-2 overflow-hidden rounded-lg border border-white/12 bg-[#0b0f16]/85 p-1 w-fit hidden sm:block">
      <canvas
        ref={canvasRef}
        width={116}
        height={116}
        className="block rounded-md w-[108px] h-[108px]"
      />
    </div>
  );
}
