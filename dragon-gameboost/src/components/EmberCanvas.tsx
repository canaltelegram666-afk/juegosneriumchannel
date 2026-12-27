import { useEffect, useRef } from 'react';

interface EmberCanvasProps {
  primaryHex: string;
  secondaryHex: string;
  intensity?: number; // 1..3
}

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  decay: number;
  hot: boolean;
}

export function EmberCanvas({ primaryHex, secondaryHex, intensity = 1 }: EmberCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = 0;
    let height = 0;
    const particles: EmberParticle[] = [];
    const maxParticles = Math.min(48, Math.round(22 * intensity));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const spawn = (randomY = false): EmberParticle => ({
      x: width * (0.15 + Math.random() * 0.7),
      y: randomY ? Math.random() * height : height * (0.75 + Math.random() * 0.25),
      vx: (Math.random() - 0.5) * 0.65,
      vy: -(0.55 + Math.random() * 1.15 * intensity),
      radius: 1.2 + Math.random() * 2.4,
      alpha: 0.45 + Math.random() * 0.55,
      decay: 0.004 + Math.random() * 0.006,
      hot: Math.random() > 0.45,
    });

    resize();
    for (let i = 0; i < maxParticles; i++) {
      particles.push(spawn(true));
    }

    const tick = () => {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx + Math.sin(p.y * 0.03) * 0.22;
        p.y += p.vy;
        p.alpha -= p.decay;
        if (p.alpha <= 0 || p.y < -8) {
          particles[i] = spawn(false);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.hot ? secondaryHex : primaryHex;
        ctx.shadowBlur = 10;
        ctx.shadowColor = primaryHex;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      animId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('resize', resize);
    animId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(animId);
    };
  }, [primaryHex, secondaryHex, intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
