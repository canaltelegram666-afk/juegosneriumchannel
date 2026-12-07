import React, { useEffect, useRef, useState } from 'react';
import { ELF_SKINS } from '../data/gameData';
import { ElfSkinId } from '../types/game';
import { audioEngine } from '../utils/audio';
import { ASSET_PATHS, ResilientArt } from './IconsAndArt';

interface CounterattackMiniGameProps {
  onComplete: (result: { victory: boolean; stolenCoins: number; unlockedSkin?: ElfSkinId }) => void;
  onCancel: () => void;
  unlockedSkins: ElfSkinId[];
}

interface GoblinGuard {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
}

interface Crate {
  id: number;
  x: number;
  y: number;
  hp: number;
  opened: boolean;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fromPlayer: boolean;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export const CounterattackMiniGame: React.FC<CounterattackMiniGameProps> = ({
  onComplete,
  onCancel,
  unlockedSkins,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<'briefing' | 'playing' | 'ended'>('briefing');
  const [hudState, setHudState] = useState({
    hp: 100,
    vaultHp: 450,
    timeLeft: 45,
    coins: 0,
  });
  const [finalOutcome, setFinalOutcome] = useState<{
    victory: boolean;
    stolenCoins: number;
    unlockedSkin?: ElfSkinId;
  } | null>(null);

  const keysRef = useRef<Record<string, boolean>>({});
  const mouseRef = useRef({ x: 400, y: 240 });

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = true;
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    audioEngine.setIntense(true);
    audioEngine.startMusic();

    const W = canvas.width;
    const H = canvas.height;

    const player = {
      x: 90,
      y: H / 2,
      hp: 100,
      speed: 225,
      fireCd: 0,
      dashCd: 0,
      invuln: 0,
    };

    const vault = {
      x: W - 95,
      y: H / 2,
      hp: 450,
      maxHp: 450,
      fireCd: 1.2,
    };

    const guards: GoblinGuard[] = [
      { id: 1, x: 310, y: 120, vx: 0, vy: 78, hp: 70, maxHp: 70 },
      { id: 2, x: 450, y: 340, vx: 0, vy: -88, hp: 85, maxHp: 85 },
      { id: 3, x: 590, y: 200, vx: 55, vy: 65, hp: 95, maxHp: 95 },
    ];

    const crates: Crate[] = [
      { id: 1, x: 240, y: 100, hp: 35, opened: false },
      { id: 2, x: 260, y: 380, hp: 35, opened: false },
      { id: 3, x: 520, y: 95, hp: 40, opened: false },
      { id: 4, x: 530, y: 385, hp: 40, opened: false },
    ];

    const projectiles: Projectile[] = [];
    const sparks: Spark[] = [];
    let stolenCoins = 40;
    let timeLeft = 45;
    let ended = false;
    let lastTime = performance.now();
    let hudSync = 0;

    const spawnBurst = (x: number, y: number, color: string, count = 12) => {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 40 + Math.random() * 140;
        sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.45, color });
      }
    };

    const shootShuriken = (targetX: number, targetY: number) => {
      if (player.fireCd > 0) return;
      const dx = targetX - player.x;
      const dy = targetY - player.y;
      const len = Math.hypot(dx, dy) || 1;
      projectiles.push({
        x: player.x,
        y: player.y,
        vx: (dx / len) * 430,
        vy: (dy / len) * 430,
        fromPlayer: true,
      });
      player.fireCd = 0.2;
      audioEngine.playSlash();
    };

    const onMouseDown = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const sx = ((e.clientX - rect.left) / rect.width) * W;
      const sy = ((e.clientY - rect.top) / rect.height) * H;
      mouseRef.current = { x: sx, y: sy };
      shootShuriken(sx, sy);
    };

    const onMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseRef.current = {
        x: ((e.clientX - rect.left) / rect.width) * W,
        y: ((e.clientY - rect.top) / rect.height) * H,
      };
    };

    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('mousemove', onMouseMove);

    let rafId = 0;

    const finish = (victory: boolean) => {
      if (ended) return;
      ended = true;
      const bonus = victory ? 180 : 0;
      const total = stolenCoins + bonus;
      let newSkin: ElfSkinId | undefined;
      if (victory) {
        const locked = ELF_SKINS.filter((s) => !unlockedSkins.includes(s.id));
        if (locked.length > 0) {
          newSkin = locked[0].id;
        }
        audioEngine.playVictory();
      } else {
        audioEngine.playDefeat();
      }
      setFinalOutcome({ victory, stolenCoins: total, unlockedSkin: newSkin });
      setPhase('ended');
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (ended) return;

      timeLeft = Math.max(0, timeLeft - dt);
      if (timeLeft <= 0) {
        finish(false);
        return;
      }

      // Movement
      const k = keysRef.current;
      let mx = 0;
      let my = 0;
      if (k['w'] || k['arrowup']) my -= 1;
      if (k['s'] || k['arrowdown']) my += 1;
      if (k['a'] || k['arrowleft']) mx -= 1;
      if (k['d'] || k['arrowright']) mx += 1;
      if (mx !== 0 || my !== 0) {
        const l = Math.hypot(mx, my);
        player.x = Math.max(26, Math.min(W - 26, player.x + (mx / l) * player.speed * dt));
        player.y = Math.max(26, Math.min(H - 26, player.y + (my / l) * player.speed * dt));
      }

      if (k[' ']) {
        shootShuriken(mouseRef.current.x, mouseRef.current.y);
      }

      if (k['shift'] && player.dashCd <= 0) {
        const dx = mouseRef.current.x - player.x;
        const dy = mouseRef.current.y - player.y;
        const l = Math.hypot(dx, dy) || 1;
        player.x = Math.max(26, Math.min(W - 26, player.x + (dx / l) * 95));
        player.y = Math.max(26, Math.min(H - 26, player.y + (dy / l) * 95));
        player.dashCd = 1.6;
        player.invuln = 0.35;
        spawnBurst(player.x, player.y, '#22d3ee', 10);
        audioEngine.playSlash();
      }

      player.fireCd = Math.max(0, player.fireCd - dt);
      player.dashCd = Math.max(0, player.dashCd - dt);
      player.invuln = Math.max(0, player.invuln - dt);

      // Vault turret fires snow-lasers
      vault.fireCd -= dt;
      if (vault.fireCd <= 0) {
        const dx = player.x - vault.x;
        const dy = player.y - vault.y;
        const l = Math.hypot(dx, dy) || 1;
        for (const offset of [-0.18, 0, 0.18]) {
          const baseA = Math.atan2(dy, dx) + offset;
          projectiles.push({
            x: vault.x,
            y: vault.y,
            vx: Math.cos(baseA) * 230,
            vy: Math.sin(baseA) * 230,
            fromPlayer: false,
          });
        }
        vault.fireCd = 1.35;
      }

      // Guards patrol & shoot
      for (const g of guards) {
        if (g.hp <= 0) continue;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        if (g.y < 55 || g.y > H - 55) g.vy *= -1;
        if (g.x < 180 || g.x > W - 150) g.vx *= -1;
        if (Math.random() < dt * 0.9) {
          const dx = player.x - g.x;
          const dy = player.y - g.y;
          const l = Math.hypot(dx, dy) || 1;
          projectiles.push({
            x: g.x,
            y: g.y,
            vx: (dx / l) * 210,
            vy: (dy / l) * 210,
            fromPlayer: false,
          });
        }
      }

      // Update projectiles
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.x < 0 || p.x > W || p.y < 0 || p.y > H) {
          projectiles.splice(i, 1);
          continue;
        }

        if (p.fromPlayer) {
          let hit = false;
          for (const g of guards) {
            if (g.hp > 0 && Math.hypot(p.x - g.x, p.y - g.y) < 22) {
              g.hp -= 26;
              hit = true;
              spawnBurst(p.x, p.y, '#84cc16', 8);
              if (g.hp <= 0) {
                stolenCoins += 35;
                audioEngine.playCrunch();
                spawnBurst(g.x, g.y, '#facc15', 16);
              }
              break;
            }
          }
          if (!hit) {
            for (const c of crates) {
              if (!c.opened && Math.hypot(p.x - c.x, p.y - c.y) < 22) {
                c.hp -= 20;
                hit = true;
                spawnBurst(p.x, p.y, '#f59e0b', 6);
                if (c.hp <= 0) {
                  c.opened = true;
                  stolenCoins += 45;
                  audioEngine.playDing();
                  spawnBurst(c.x, c.y, '#fde047', 16);
                }
                break;
              }
            }
          }
          if (!hit && Math.hypot(p.x - vault.x, p.y - vault.y) < 38) {
            vault.hp = Math.max(0, vault.hp - 25);
            hit = true;
            spawnBurst(p.x, p.y, '#f43f5e', 8);
            if (vault.hp <= 0) {
              spawnBurst(vault.x, vault.y, '#fbbf24', 32);
              finish(true);
              return;
            }
          }
          if (hit) projectiles.splice(i, 1);
        } else {
          if (player.invuln <= 0 && Math.hypot(p.x - player.x, p.y - player.y) < 18) {
            player.hp = Math.max(0, player.hp - 14);
            player.invuln = 0.25;
            projectiles.splice(i, 1);
            spawnBurst(player.x, player.y, '#f43f5e', 10);
            if (player.hp <= 0) {
              finish(false);
              return;
            }
          }
        }
      }

      // Update sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) sparks.splice(i, 1);
      }

      // Draw Arena
      ctx.fillStyle = '#0c1610';
      ctx.fillRect(0, 0, W, H);

      // Floor grid
      ctx.strokeStyle = 'rgba(132, 204, 22, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < W; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 0; gy < H; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      // Crates
      for (const c of crates) {
        if (c.opened) continue;
        ctx.fillStyle = '#92400e';
        ctx.fillRect(c.x - 16, c.y - 16, 32, 32);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.strokeRect(c.x - 16, c.y - 16, 32, 32);
        ctx.fillStyle = '#fef3c7';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('$', c.x, c.y + 4);
      }

      // Vault Fortress Core (armored octagonal stronghold)
      ctx.save();
      ctx.translate(vault.x, vault.y);
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#84cc16';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 + now * 0.0008;
        const px = Math.cos(a) * 34;
        const py = Math.sin(a) * 34;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#bef264';
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(14, 0);
      ctx.lineTo(0, 16);
      ctx.lineTo(-14, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Vault HP Bar
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(vault.x - 36, vault.y - 52, 72, 8);
      ctx.fillStyle = '#84cc16';
      ctx.fillRect(vault.x - 36, vault.y - 52, 72 * (vault.hp / vault.maxHp), 8);

      // Goblin Guards (pointy ears, armor vest, spear)
      for (const g of guards) {
        if (g.hp <= 0) continue;
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.fillStyle = '#4d7c0f';
        // Ears
        ctx.beginPath();
        ctx.moveTo(-14, -3);
        ctx.lineTo(-22, -9);
        ctx.lineTo(-11, 3);
        ctx.moveTo(14, -3);
        ctx.lineTo(22, -9);
        ctx.lineTo(11, 3);
        ctx.fill();
        // Body
        ctx.beginPath();
        ctx.roundRect(-13, -13, 26, 26, 6);
        ctx.fill();
        ctx.strokeStyle = '#d9f99d';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        // Eyes
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-7, -5, 4, 3);
        ctx.fillRect(3, -5, 4, 3);
        // Spear
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-16, 10);
        ctx.lineTo(-16, -18);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#0f172a';
        ctx.fillRect(g.x - 16, g.y - 25, 32, 5);
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(g.x - 16, g.y - 25, 32 * (g.hp / g.maxHp), 5);
      }

      // Ninja Elf Player (hood, peppermint scarf, aiming towards cursor)
      ctx.save();
      ctx.translate(player.x, player.y);
      const aimAngle = Math.atan2(mouseRef.current.y - player.y, mouseRef.current.x - player.x);
      // Flowing scarf
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-8, 4);
      ctx.quadraticCurveTo(-18, 8 + Math.sin(now * 0.015) * 4, -26, 12);
      ctx.stroke();
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.rotate(aimAngle);
      // Hood & shoulders
      ctx.fillStyle = player.invuln > 0 ? '#38bdf8' : '#b91c1c';
      ctx.beginPath();
      ctx.roundRect(-14, -14, 28, 28, 8);
      ctx.fill();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Candy katana blade pointing forward
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(10, 5, 16, 3.5);
      // Mask eyes
      ctx.fillStyle = '#fecaca';
      ctx.fillRect(2, -7, 8, 14);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(5, -4, 3, 2.5);
      ctx.fillRect(5, 1.5, 3, 2.5);
      ctx.restore();

      // Projectiles (spinning shurikens & snow-bolts)
      for (const p of projectiles) {
        ctx.save();
        ctx.translate(p.x, p.y);
        if (p.fromPlayer) {
          ctx.rotate(now * 0.03);
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(-6, 0);
          ctx.lineTo(6, 0);
          ctx.moveTo(0, -6);
          ctx.lineTo(0, 6);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#a3e635';
          ctx.beginPath();
          ctx.moveTo(0, -6);
          ctx.lineTo(6, 0);
          ctx.lineTo(0, 6);
          ctx.lineTo(-6, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Sparks
      for (const s of sparks) {
        ctx.globalAlpha = Math.max(0, s.life * 2);
        ctx.fillStyle = s.color;
        ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;

      // Crosshair
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mouseRef.current.x, mouseRef.current.y, 10, 0, Math.PI * 2);
      ctx.stroke();

      hudSync += dt;
      if (hudSync > 0.1) {
        hudSync = 0;
        setHudState({
          hp: player.hp,
          vaultHp: vault.hp,
          timeLeft: Math.ceil(timeLeft),
          coins: stolenCoins,
        });
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('mousedown', onMouseDown);
      canvas.removeEventListener('mousemove', onMouseMove);
    };
  }, [phase, unlockedSkins]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl rounded-xl border border-emerald-500/30 bg-[#0d1924] p-6 shadow-2xl">
        {phase === 'briefing' && (
          <div className="grid gap-6 md:grid-cols-[240px_1fr] items-center">
            <div className="overflow-hidden rounded-lg border border-white/10">
              <ResilientArt
                src={ASSET_PATHS.elfNinja}
                alt="Elfo Ninja en modo contraataque"
                className="h-60 w-full object-cover"
              />
            </div>
            <div>
              <p className="text-xs font-medium text-emerald-400">Modo Contraataque Desbloqueado</p>
              <h2 className="mt-1 font-display text-3xl font-bold text-white">
                Invasión a la Base del Grinch
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Has resistido 5 oleadas. Ahora tomas el control directo del Elfo Ninja para
                infiltrarte en el puesto avanzado del Grinch. Destruye los cofres de botín y
                derriba el núcleo de la bóveda antes de que acaben los 45 segundos.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-300 bg-slate-900/70 p-3 rounded-lg border border-white/5">
                <div>Moverse: WASD o Flechas</div>
                <div>Lanzar shuriken: Clic o Espacio</div>
                <div>Impulso ninja: Shift</div>
                <div>Recompensa: Monedas y Skin exclusiva</div>
              </div>
              <div className="mt-6 flex items-center gap-3">
                <button
                  onClick={() => setPhase('playing')}
                  className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors"
                >
                  Iniciar Contraataque
                </button>
                <button
                  onClick={onCancel}
                  className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 transition-colors"
                >
                  Volver a Defensa
                </button>
              </div>
            </div>
          </div>
        )}

        {phase === 'playing' && (
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-4 text-sm">
              <div className="flex items-center gap-4 font-mono-num">
                <span className="text-rose-400 font-semibold">Salud Ninja: {hudState.hp}/100</span>
                <span className="text-slate-600">·</span>
                <span className="text-lime-400 font-semibold">Bóveda Grinch: {hudState.vaultHp}</span>
                <span className="text-slate-600">·</span>
                <span className="text-amber-400 font-semibold">Botín: +{hudState.coins} Monedas</span>
              </div>
              <div className="font-mono-num text-base font-bold text-white">
                {hudState.timeLeft}s restantes
              </div>
            </div>
            <canvas
              ref={canvasRef}
              width={820}
              height={460}
              className="w-full rounded-lg border border-lime-500/30 bg-[#0c1610] cursor-crosshair"
            />
            <p className="mt-2 text-xs text-slate-400">
              Controles: WASD / Flechas para moverte · Clic o Espacio para lanzar shurikens · Shift para esquivar con impulso
            </p>
          </div>
        )}

        {phase === 'ended' && finalOutcome && (
          <div className="text-center py-6">
            <h2 className="font-display text-3xl font-bold text-white">
              {finalOutcome.victory ? '¡Bóveda Saqueada con Éxito!' : 'Retirada Táctica del Taller'}
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              {finalOutcome.victory
                ? 'El Elfo Ninja destruyó la bóveda del Grinch y aseguró un botín festivo.'
                : 'Conseguiste escapar con parte del botín antes de que cerraran las puertas.'}
            </p>
            <div className="mt-5 inline-flex items-center gap-6 rounded-lg border border-white/10 bg-slate-900/80 px-6 py-4 font-mono-num">
              <div>
                <div className="text-xs text-slate-400">Monedas robadas</div>
                <div className="text-xl font-bold text-amber-400">+{finalOutcome.stolenCoins}</div>
              </div>
              {finalOutcome.unlockedSkin && (
                <div>
                  <div className="text-xs text-slate-400">Skin Desbloqueada</div>
                  <div className="text-base font-bold text-emerald-400">
                    {ELF_SKINS.find((s) => s.id === finalOutcome.unlockedSkin)?.name}
                  </div>
                </div>
              )}
            </div>
            <div className="mt-6">
              <button
                onClick={() => onComplete(finalOutcome)}
                className="rounded-lg bg-amber-500 px-6 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
              >
                Reclamar Botín y Continuar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
