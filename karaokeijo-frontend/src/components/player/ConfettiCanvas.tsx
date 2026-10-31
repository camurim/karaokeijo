import React, { useEffect, useRef } from 'react';

interface ConfettiCanvasProps {
  durationMs?: number;
  particleCount?: number;
}

interface Particle {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  vx: number;
  vy: number;
  rotation: number;
  rotationSpeed: number;
  opacity: number;
}

const THEME_CONFETTI_COLORS = [
  '#FFC800', // Brand Yellow
  '#FF8400', // Brand Orange
  '#B438DE', // Brand Purple
  '#FFD93D', // Yellow Light
  '#F8F5FE', // White Light
  '#10B981', // Emerald
];

export const ConfettiCanvas: React.FC<ConfettiCanvasProps> = ({
  durationMs = 8000,
  particleCount = 120,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (canvas) {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
      }
    };
    window.addEventListener('resize', handleResize);

    // Create particles originating from two side cannons
    const particles: Particle[] = [];
    for (let i = 0; i < particleCount; i++) {
      const fromLeft = i % 2 === 0;
      particles.push({
        x: fromLeft ? width * 0.1 : width * 0.9,
        y: height * 0.85,
        w: Math.random() * 12 + 6,
        h: Math.random() * 8 + 4,
        color: THEME_CONFETTI_COLORS[Math.floor(Math.random() * THEME_CONFETTI_COLORS.length)],
        vx: fromLeft ? Math.random() * 14 + 6 : -(Math.random() * 14 + 6),
        vy: -(Math.random() * 22 + 10),
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 12,
        opacity: 1,
      });
    }

    let animationFrameId: number;
    const startTime = performance.now();

    const render = (now: number) => {
      ctx.clearRect(0, 0, width, height);

      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.45; // gravity
        p.vx *= 0.985; // air drag
        p.rotation += p.rotationSpeed;

        if (progress > 0.6) {
          p.opacity = Math.max(0, 1 - (progress - 0.6) / 0.4);
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.globalAlpha = p.opacity;
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }

      if (elapsed < durationMs) {
        animationFrameId = requestAnimationFrame(render);
      }
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, [durationMs, particleCount]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-50 pointer-events-none w-full h-full"
    />
  );
};
