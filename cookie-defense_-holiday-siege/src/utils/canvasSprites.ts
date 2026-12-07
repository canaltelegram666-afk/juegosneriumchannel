import { ElfSkinId, EnemyCosmeticId, EnemyKind, TowerType } from '../types/game';

export function drawTowerSprite(
  ctx: CanvasRenderingContext2D,
  type: TowerType,
  x: number,
  y: number,
  chargeAnim: number,
  elfSkin: ElfSkinId,
  hasSynergy: boolean,
  timeMs: number,
  level = 1
) {
  ctx.save();
  ctx.translate(x, y);

  // Level 3 golden runic aura on ground
  if (level >= 3) {
    const pulse = 22 + Math.sin(timeMs * 0.006) * 2.5;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
    ctx.beginPath();
    ctx.arc(0, 2, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 2, pulse, 0, Math.PI * 2);
    ctx.stroke();
  } else if (level === 2) {
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 2, 20, 0, Math.PI * 2);
    ctx.stroke();
  }

  const evoScale = level >= 3 ? 1.14 : level === 2 ? 1.07 : 1;
  ctx.scale(evoScale, evoScale);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Base pedestal evolved per level
  ctx.fillStyle = level >= 3 ? '#312e18' : level === 2 ? '#13312e' : '#1e293b';
  ctx.strokeStyle =
    level >= 3
      ? '#facc15'
      : hasSynergy
        ? '#fbbf24'
        : level === 2
          ? '#34d399'
          : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = level >= 3 ? 2.6 : hasSynergy || level === 2 ? 2.2 : 1.2;
  ctx.beginPath();
  ctx.roundRect(-15, -6, 30, 20, 6);
  ctx.fill();
  ctx.stroke();

  // Level 2 & 3 pedestal flank armor wings
  if (level >= 2) {
    ctx.fillStyle = level >= 3 ? '#facc15' : '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(-20, 4);
    ctx.lineTo(-16, 9);
    ctx.moveTo(16, 0);
    ctx.lineTo(20, 4);
    ctx.lineTo(16, 9);
    ctx.fill();
  }

  if (type === 'elf') {
    if (elfSkin === 'ninja') {
      // Flowing scarf
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.quadraticCurveTo(-18, 4 + Math.sin(timeMs * 0.01) * 3, -22, 10);
      ctx.stroke();
      // Ninja hood & mask
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.roundRect(-10, -14, 20, 22, 6);
      ctx.fill();
      ctx.fillStyle = '#fecaca';
      ctx.fillRect(-6, -8, 12, 5);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-4, -7, 2.5, 2.5);
      ctx.fillRect(1.5, -7, 2.5, 2.5);
      // Shuriken in hand
      ctx.save();
      ctx.translate(12, 0);
      ctx.rotate(timeMs * 0.008 * (1 + chargeAnim));
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(5, 0);
      ctx.moveTo(0, -5);
      ctx.lineTo(0, 5);
      ctx.stroke();
      ctx.restore();
    } else if (elfSkin === 'mage') {
      // Robe
      ctx.fillStyle = '#6d28d9';
      ctx.beginPath();
      ctx.moveTo(-12, 12);
      ctx.lineTo(0, -12);
      ctx.lineTo(12, 12);
      ctx.closePath();
      ctx.fill();
      // Wizard hat
      ctx.fillStyle = '#4c1d95';
      ctx.beginPath();
      ctx.moveTo(-11, -7);
      ctx.lineTo(0, -24);
      ctx.lineTo(11, -7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-12, -8, 24, 3);
      // Glowing staff
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(11, 12);
      ctx.lineTo(11, -12);
      ctx.stroke();
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.arc(11, -14, 4 + chargeAnim * 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (elfSkin === 'mech') {
      // Metallic chassis
      ctx.fillStyle = '#0e7490';
      ctx.beginPath();
      ctx.roundRect(-12, -12, 24, 22, 4);
      ctx.fill();
      // Visor
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(-8, -7, 16, 5);
      // Twin laser barrels
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(9, -6, 9, 4);
      ctx.fillRect(9, 1, 9, 4);
      // Core glow
      ctx.fillStyle = '#67e8f9';
      ctx.beginPath();
      ctx.arc(0, 4, 3 + chargeAnim * 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Classic Elf Archer
      ctx.fillStyle = '#059669';
      ctx.beginPath();
      ctx.roundRect(-10, -4, 20, 15, 5);
      ctx.fill();
      // Head
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(0, -8, 7, 0, Math.PI * 2);
      ctx.fill();
      // Pointy green hat with golden bell
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.moveTo(-9, -11);
      ctx.lineTo(2, -25);
      ctx.lineTo(9, -11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(2, -25, 2.5, 0, Math.PI * 2);
      ctx.fill();
      // Recurve bow & drawn arrow
      const pull = chargeAnim * 5;
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(8, -2, 10, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(10, -11);
      ctx.lineTo(8 - pull, -2);
      ctx.lineTo(10, 7);
      ctx.stroke();
      // Nocked arrow
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(8 - pull, -2);
      ctx.lineTo(21 - pull, -2);
      ctx.stroke();
    }
  } else if (type === 'dog') {
    // Guard Dog silhouette: body, floppy ears, snout, red collar
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.roundRect(-11, -3, 22, 15, 6);
    ctx.fill();
    // Tail wag
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-11, 4);
    ctx.lineTo(-17, -2 + Math.sin(timeMs * 0.015) * 4);
    ctx.stroke();
    // Head
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(0, -8, 9, 0, Math.PI * 2);
    ctx.fill();
    // Floppy ears
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.ellipse(-9, -7, 3.5, 6.5, 0.25, 0, Math.PI * 2);
    ctx.ellipse(9, -7, 3.5, 6.5, -0.25, 0, Math.PI * 2);
    ctx.fill();
    // Collar + tag
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(-7, 0, 14, 3);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(0, 3, 2.2, 0, Math.PI * 2);
    ctx.fill();
    // Eyes & nose
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-3, -10, 1.5, 0, Math.PI * 2);
    ctx.arc(3, -10, 1.5, 0, Math.PI * 2);
    ctx.arc(0, -6, 2.2, 0, Math.PI * 2);
    ctx.fill();
    // Bark sonic arcs when charging
    if (chargeAnim > 0.6) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, -6, 13 + (chargeAnim - 0.6) * 20, -0.8, 0.8);
      ctx.stroke();
    }
  } else if (type === 'trap') {
    // Mouse Trap: wooden board, metal spring arm, golden cheese bait
    ctx.fillStyle = '#7f1d1d';
    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-14, -10, 28, 20, 3);
    ctx.fill();
    ctx.stroke();
    // Coiled spring
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
    // Snap bar
    const armOffset = -6 - chargeAnim * 5;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-10, armOffset, 20, 7);
    // Golden cheese/cookie bait
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(-5, 5);
    ctx.lineTo(5, 5);
    ctx.lineTo(2, -1);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'snowman') {
    // Snowman: two snow spheres, scarf, top hat, carrot nose
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 4, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -8, 8, 0, Math.PI * 2);
    ctx.fill();
    // Red scarf
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(-7, -2, 14, 3.5);
    ctx.fillRect(3, 0, 3.5, 7);
    // Top hat
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-9, -16, 18, 2.5);
    ctx.fillRect(-6, -24, 12, 8);
    // Carrot nose
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(9, -7);
    ctx.lineTo(0, -6);
    ctx.closePath();
    ctx.fill();
    // Coal eyes
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-2.5, -11, 1.3, 0, Math.PI * 2);
    ctx.arc(2.5, -11, 1.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'bell') {
    // Christmas Bell on wooden belfry frame
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-12, 10);
    ctx.lineTo(-12, -14);
    ctx.lineTo(12, -14);
    ctx.lineTo(12, 10);
    ctx.stroke();
    // Swaying golden bell
    const sway = Math.sin(timeMs * 0.008) * 0.14 * (0.3 + chargeAnim);
    ctx.save();
    ctx.translate(0, -12);
    ctx.rotate(sway);
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-8, 16);
    ctx.quadraticCurveTo(-7, 2, 0, 2);
    ctx.quadraticCurveTo(7, 2, 8, 16);
    ctx.lineTo(11, 20);
    ctx.lineTo(-11, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 21, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Holly accent
    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.arc(-4, -15, 3, 0, Math.PI * 2);
    ctx.arc(4, -15, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(0, -15, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'led') {
    // Festive Christmas Light Spire
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.moveTo(-12, 10);
    ctx.lineTo(0, -18);
    ctx.lineTo(12, 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#86efac';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Twinkling LED bulbs
    const bulbs = [
      { bx: 0, by: -18, c: '#facc15' },
      { bx: -5, by: -6, c: '#f43f5e' },
      { bx: 5, by: -4, c: '#22d3ee' },
      { bx: -7, by: 5, c: '#c084fc' },
      { bx: 6, by: 6, c: '#fbbf24' },
    ];
    const phase = Math.floor(timeMs / 250);
    bulbs.forEach((b, idx) => {
      ctx.fillStyle = b.c;
      ctx.globalAlpha = (idx + phase) % 2 === 0 ? 1 : 0.45;
      ctx.beginPath();
      ctx.arc(b.bx, b.by, idx === 0 ? 3.8 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  // Level 3 Golden Crown & Orbiting Sparks
  if (level >= 3) {
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-7, -23);
    ctx.lineTo(-9, -30);
    ctx.lineTo(-3, -26);
    ctx.lineTo(0, -32);
    ctx.lineTo(3, -26);
    ctx.lineTo(9, -30);
    ctx.lineTo(7, -23);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    for (let k = 0; k < 2; k++) {
      const a = timeMs * 0.004 + k * Math.PI;
      const sx = Math.cos(a) * 18;
      const sy = Math.sin(a) * 10 - 4;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (level === 2) {
    // Silver chevron crest
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.moveTo(-5, -24);
    ctx.lineTo(0, -29);
    ctx.lineTo(5, -24);
    ctx.lineTo(0, -26.5);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

export function drawEnemySprite(
  ctx: CanvasRenderingContext2D,
  kind: EnemyKind,
  x: number,
  y: number,
  radius: number,
  frozen: boolean,
  stunned: boolean,
  blinded: boolean,
  hidden: boolean,
  cosmetics: EnemyCosmeticId[],
  timeMs: number
) {
  ctx.save();
  ctx.translate(x, y);
  if (hidden) ctx.globalAlpha = 0.35;

  const wobble = Math.sin(timeMs * 0.012 + x * 0.05) * 2;

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, radius * 0.85, radius * 0.9, radius * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();

  const iceTint = frozen ? '#7dd3fc' : null;

  if (kind === 'squirrel' || kind === 'fox') {
    const bodyCol = iceTint || (kind === 'squirrel' ? '#b45309' : '#ea580c');
    // Fluffy tail
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.ellipse(-radius * 0.75, -2 + wobble * 0.5, 7, 10, -0.5, 0, Math.PI * 2);
    ctx.fill();
    if (kind === 'fox') {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(-radius * 0.95, -6, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Body + pointy ears
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.roundRect(-radius * 0.7, -radius * 0.65, radius * 1.4, radius * 1.3, 6);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-7, -radius * 0.6);
    ctx.lineTo(-4, -radius * 1.15);
    ctx.lineTo(0, -radius * 0.6);
    ctx.moveTo(2, -radius * 0.6);
    ctx.lineTo(6, -radius * 1.15);
    ctx.lineTo(9, -radius * 0.6);
    ctx.fill();
    // Eyes
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(3, -3, 1.8, 0, Math.PI * 2);
    ctx.arc(8, -3, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'choco_mouse') {
    // Mouse with big round ears + whiskers
    const col = iceTint || '#78350f';
    if (cosmetics.includes('jetpack_goblin')) {
      // ignore
    }
    // Tail
    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.8, 2);
    ctx.quadraticCurveTo(-radius * 1.4, -4 + wobble, -radius * 1.6, 4);
    ctx.stroke();
    // Ears
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(-6, -radius * 0.75, 6, 0, Math.PI * 2);
    ctx.arc(6, -radius * 0.75, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f9a8d4';
    ctx.beginPath();
    ctx.arc(-6, -radius * 0.75, 3, 0, Math.PI * 2);
    ctx.arc(6, -radius * 0.75, 3, 0, Math.PI * 2);
    ctx.fill();
    // Body
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(0, 1, radius * 0.95, radius * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
    // Nose
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(radius * 0.75, 1, 2.5, 0, Math.PI * 2);
    ctx.fill();
    if (cosmetics.includes('top_hat_mice')) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-9, -radius - 2, 18, 3);
      ctx.fillRect(-6, -radius - 11, 12, 9);
      ctx.fillStyle = '#e11d48';
      ctx.fillRect(-6, -radius - 4, 12, 2);
    }
  } else if (kind === 'goblin') {
    if (cosmetics.includes('jetpack_goblin')) {
      ctx.fillStyle = '#64748b';
      ctx.fillRect(-radius - 4, -6, 6, 14);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-radius - 3, 8);
      ctx.lineTo(-radius + 1, 8);
      ctx.lineTo(-radius - 1, 16 + Math.random() * 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = iceTint || '#65a30d';
    // Pointy goblin ears
    ctx.beginPath();
    ctx.moveTo(-radius, -3);
    ctx.lineTo(-radius - 7, -8);
    ctx.lineTo(-radius + 4, 3);
    ctx.moveTo(radius, -3);
    ctx.lineTo(radius + 7, -8);
    ctx.lineTo(radius - 4, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-radius * 0.85, -radius * 0.85, radius * 1.7, radius * 1.7, 7);
    ctx.fill();
    // Eyes
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-6, -4, 4, 3);
    ctx.fillRect(2, -4, 4, 3);
  } else if (kind === 'robot' || kind === 'mech_snowman') {
    const col = iceTint || (kind === 'robot' ? '#64748b' : '#93c5fd');
    // Wind-up key
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.lineTo(0, -radius - 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-3, -radius - 7, 3, 0, Math.PI * 2);
    ctx.arc(3, -radius - 7, 3, 0, Math.PI * 2);
    ctx.stroke();
    // Square robotic body
    ctx.fillStyle = col;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-radius * 0.85, -radius * 0.85, radius * 1.7, radius * 1.7, 4);
    ctx.fill();
    ctx.stroke();
    // Glowing visor
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-radius * 0.55, -5, radius * 1.1, 4);
  } else if (kind === 'gummy') {
    ctx.fillStyle = iceTint || '#ec4899';
    ctx.beginPath();
    ctx.arc(-6, -radius * 0.75, 5, 0, Math.PI * 2);
    ctx.arc(6, -radius * 0.75, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-radius * 0.85, -radius * 0.7, radius * 1.7, radius * 1.55, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(-4, -5, 3, 5, -0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'penguin') {
    ctx.save();
    ctx.rotate(wobble * 0.08);
    ctx.fillStyle = iceTint || '#1e293b';
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 0.85, radius, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(1, 2, radius * 0.52, radius * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(4, -3);
    ctx.lineTo(12, -1);
    ctx.lineTo(4, 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (kind === 'polar_bear') {
    ctx.fillStyle = iceTint || '#e2e8f0';
    ctx.beginPath();
    ctx.arc(-10, -radius * 0.7, 6, 0, Math.PI * 2);
    ctx.arc(10, -radius * 0.7, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-radius * 0.9, -radius * 0.8, radius * 1.8, radius * 1.65, 9);
    ctx.fill();
    // Steel armor plate
    ctx.fillStyle = '#475569';
    ctx.fillRect(-radius * 0.85, 2, radius * 1.7, 7);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, -1, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'lightning_boss') {
    ctx.fillStyle = iceTint || '#ca8a04';
    // Lightning crown
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(-16, -radius * 0.7);
    ctx.lineTo(-10, -radius * 1.35);
    ctx.lineTo(-2, -radius * 0.8);
    ctx.lineTo(0, -radius * 1.45);
    ctx.lineTo(4, -radius * 0.8);
    ctx.lineTo(12, -radius * 1.35);
    ctx.lineTo(16, -radius * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = iceTint || '#eab308';
    ctx.beginPath();
    ctx.roundRect(-radius * 0.9, -radius * 0.85, radius * 1.8, radius * 1.7, 10);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-10, -5, 6, 4);
    ctx.fillRect(4, -5, 6, 4);
  } else if (kind === 'grinch_boss') {
    // Iron Sleigh Throne
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#84cc16';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-radius * 1.05, -radius * 0.65, radius * 2.1, radius * 1.5, 8);
    ctx.fill();
    ctx.stroke();
    // Grinch head & shoulders
    ctx.fillStyle = iceTint || '#4d7c0f';
    ctx.beginPath();
    ctx.arc(0, -4, radius * 0.72, 0, Math.PI * 2);
    ctx.fill();
    // Santa Hat
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-14, -14);
    ctx.lineTo(4, -radius * 1.25);
    ctx.lineTo(15, -14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-15, -16, 30, 5);
    if (cosmetics.includes('sunglasses_grinch')) {
      ctx.fillStyle = '#020617';
      ctx.fillRect(-13, -8, 11, 6);
      ctx.fillRect(2, -8, 11, 6);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.strokeRect(-13, -8, 11, 6);
      ctx.strokeRect(2, -8, 11, 6);
    } else {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-9, -7, 5, 3);
      ctx.fillRect(4, -7, 5, 3);
    }
  }

  // Status indicator rings (stun/blind)
  if (stunned) {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, -radius - 4, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (blinded) {
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawProjectileSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  vx: number,
  vy: number,
  sourceType: TowerType,
  elfSkin: ElfSkinId,
  color: string,
  timeMs: number
) {
  ctx.save();
  ctx.translate(x, y);
  const angle = Math.atan2(vy, vx);

  if (sourceType === 'elf') {
    if (elfSkin === 'ninja') {
      ctx.rotate(timeMs * 0.025);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(6, 0);
      ctx.moveTo(0, -6);
      ctx.lineTo(0, 6);
      ctx.stroke();
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (elfSkin === 'mage') {
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Wooden arrow with red fletching
      ctx.rotate(angle);
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(4, -3);
      ctx.lineTo(4, 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-9, -2.5, 3, 5);
    }
  } else if (sourceType === 'snowman') {
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    // Dazzling LED star bolt
    ctx.rotate(timeMs * 0.015);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(2, -2);
    ctx.lineTo(6, 0);
    ctx.lineTo(2, 2);
    ctx.lineTo(0, 6);
    ctx.lineTo(-2, 2);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-2, -2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawRudolphLaser(ctx: CanvasRenderingContext2D, width: number, y: number) {
  ctx.save();
  // Laser beam sweep
  ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
  ctx.fillRect(0, y - 24, width, 48);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(0, y - 5, width, 10);

  // Rudolph reindeer head flying on left
  ctx.translate(46, y);
  // Antlers
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-6, -12);
  ctx.lineTo(-14, -26);
  ctx.moveTo(-10, -20);
  ctx.lineTo(-4, -25);
  ctx.moveTo(4, -12);
  ctx.lineTo(10, -26);
  ctx.stroke();
  // Coat head
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Glowing red nose
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(16, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(18, -2, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawSpecialMapTile(
  ctx: CanvasRenderingContext2D,
  kind: 'hearth' | 'ice_patch',
  x: number,
  y: number,
  timeMs: number
) {
  ctx.save();
  ctx.translate(x, y);

  if (kind === 'hearth') {
    const glow = 28 + Math.sin(timeMs * 0.006) * 3;
    ctx.fillStyle = 'rgba(249, 115, 22, 0.14)';
    ctx.beginPath();
    ctx.arc(0, 0, glow, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Stone fire pit ring
    ctx.fillStyle = '#475569';
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * 11, Math.sin(ang) * 8, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crossed logs
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-7, -3);
    ctx.lineTo(7, 3);
    ctx.moveTo(7, -3);
    ctx.lineTo(-7, 3);
    ctx.stroke();

    // Animated warm flame
    const flicker = Math.sin(timeMs * 0.015) * 2;
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(-6, 2);
    ctx.quadraticCurveTo(-2, -14 + flicker, 0, -15 + flicker);
    ctx.quadraticCurveTo(4, -12, 6, 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(-3, 2);
    ctx.quadraticCurveTo(0, -8 + flicker * 0.6, 3, 2);
    ctx.closePath();
    ctx.fill();
  } else {
    // Crystalline ice patch along road
    ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-24, -6);
    ctx.lineTo(-8, -15);
    ctx.lineTo(14, -13);
    ctx.lineTo(25, -2);
    ctx.lineTo(16, 13);
    ctx.lineTo(-12, 15);
    ctx.lineTo(-26, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Specular ice sheen
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(-2, -9);
    ctx.moveTo(4, 2);
    ctx.lineTo(14, -2);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawFlyingSleigh(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: 1 | -1,
  timeMs: number
) {
  ctx.save();
  ctx.translate(x, y + Math.sin(timeMs * 0.008) * 4);
  ctx.scale(dir, 1);

  // Magic golden dust trail
  for (let i = 1; i <= 4; i++) {
    ctx.fillStyle = `rgba(250, 204, 21, ${0.7 - i * 0.14})`;
    ctx.beginPath();
    ctx.arc(-28 - i * 10, Math.sin(timeMs * 0.02 + i) * 3, 3.2 - i * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Golden curved sleigh runners
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-22, 11);
  ctx.lineTo(18, 11);
  ctx.quadraticCurveTo(26, 10, 24, 3);
  ctx.stroke();

  // Crimson sleigh body
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-20, -6);
  ctx.lineTo(-14, 9);
  ctx.lineTo(16, 9);
  ctx.lineTo(20, -2);
  ctx.quadraticCurveTo(6, -1, 2, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Overflowing gift sack
  ctx.fillStyle = '#16a34a';
  ctx.beginPath();
  ctx.arc(-6, -9, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(-10, -14, 7, 5);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(-2, -13, 6, 5);

  // Reindeer silhouette pulling ahead
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(34, -2);
  ctx.stroke();
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.ellipse(38, -2, 8, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(45, -7, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(49, -7, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

