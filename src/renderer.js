import { WORLD } from './entities.js';

export const SECTOR_PALETTES = [
  {
    name: 'SECTOR 01',
    shortName: 'SECTOR 01',
    skyTop: '#06081a',
    skyMid: '#121238',
    skyHorizon: '#2a1345',
    sunTop: '#ffde59',
    sunBottom: '#ff2a85',
    grid: 'rgba(0, 240, 255, 0.32)',
    groundLine: '#00f0ff',
    primary: '#00f0ff',
    accent: '#ff2a85',
    buildingFar: '#0d102b',
    buildingMid: '#13173d',
  },
  {
    name: 'SECTOR 02',
    shortName: 'SECTOR 02',
    skyTop: '#0d0718',
    skyMid: '#261138',
    skyHorizon: '#4a1b3d',
    sunTop: '#fff07c',
    sunBottom: '#ff6b35',
    grid: 'rgba(255, 168, 52, 0.34)',
    groundLine: '#ffb84d',
    primary: '#ffd166',
    accent: '#c77dff',
    buildingFar: '#160d29',
    buildingMid: '#21133b',
  },
  {
    name: 'SECTOR 03',
    shortName: 'SECTOR 03',
    skyTop: '#11040c',
    skyMid: '#290a1d',
    skyHorizon: '#4d0f28',
    sunTop: '#ff9e64',
    sunBottom: '#ff1e56',
    grid: 'rgba(255, 42, 109, 0.38)',
    groundLine: '#ff2a6d',
    primary: '#00f5d4',
    accent: '#ff2a6d',
    buildingFar: '#1a0814',
    buildingMid: '#280c1f',
  },
  {
    name: 'SECTOR 04',
    shortName: 'SECTOR 04',
    skyTop: '#031214',
    skyMid: '#07242c',
    skyHorizon: '#103c42',
    sunTop: '#80ffdb',
    sunBottom: '#00bbf9',
    grid: 'rgba(0, 255, 178, 0.36)',
    groundLine: '#00ffb2',
    primary: '#00ffb2',
    accent: '#ff3cac',
    buildingFar: '#071b21',
    buildingMid: '#0b262e',
  },
];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.resize();

    // Procedural static background assets
    this.stars = Array.from({ length: 72 }, () => ({
      x: Math.random() * WORLD.WIDTH,
      y: Math.random() * (WORLD.GROUND_Y - 120),
      r: Math.random() * 1.6 + 0.5,
      twinkle: Math.random() * Math.PI * 2,
    }));

    this.farBuildings = this._generateBuildings(18, 70, 150, 55, 105);
    this.midBuildings = this._generateBuildings(14, 55, 115, 70, 130);
    this.speedLines = Array.from({ length: 14 }, () => ({
      x: Math.random() * WORLD.WIDTH,
      y: Math.random() * (WORLD.GROUND_Y - 30) + 15,
      len: 45 + Math.random() * 85,
      speedMul: 1.4 + Math.random() * 0.9,
    }));
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = WORLD.WIDTH * this.dpr;
    this.canvas.height = WORLD.HEIGHT * this.dpr;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  _generateBuildings(count, minH, maxH, minW, maxW) {
    const list = [];
    let cursor = 0;
    for (let i = 0; i < count; i++) {
      const w = minW + Math.random() * (maxW - minW);
      const h = minH + Math.random() * (maxH - minH);
      const windows = [];
      const cols = Math.max(2, Math.floor((w - 14) / 14));
      const rows = Math.max(2, Math.floor((h - 18) / 18));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (Math.random() > 0.42) {
            windows.push({
              ox: 8 + c * 14,
              oy: 10 + r * 18,
              bright: Math.random() > 0.72,
            });
          }
        }
      }
      list.push({ x: cursor, w, h, windows });
      cursor += w + 8 + Math.random() * 20;
    }
    return { items: list, totalWidth: cursor };
  }

  render(state) {
    const ctx = this.ctx;
    const palette = SECTOR_PALETTES[Math.min(state.sector - 1, SECTOR_PALETTES.length - 1)];

    ctx.save();

    // Screen shake offset
    if (state.shakeTimer > 0) {
      const mag = state.shakeIntensity * (state.shakeTimer / state.shakeDuration);
      const sx = (Math.random() * 2 - 1) * mag;
      const sy = (Math.random() * 2 - 1) * mag;
      ctx.translate(sx, sy);
    }

    this._drawSkyAndSun(ctx, palette, state.time);
    this._drawParallaxCity(ctx, this.farBuildings, state.scrollDistance * 0.12, palette.buildingFar, null);
    this._drawParallaxCity(ctx, this.midBuildings, state.scrollDistance * 0.28, palette.buildingMid, palette.primary);
    this._drawPerspectiveGround(ctx, palette, state.scrollDistance);

    // Speed lines during high velocity or dash
    if (state.player.isDashing || state.speed > 560) {
      this._drawSpeedLines(ctx, state, palette);
    }

    // Collectible Shards
    for (const shard of state.shards) {
      this._drawShard(ctx, shard, state.time);
    }

    // Obstacles
    for (const obs of state.obstacles) {
      this._drawObstacle(ctx, obs, state.time, palette);
    }

    // Player
    if (state.player.alive) {
      this._drawPlayer(ctx, state.player, palette, state.time, state.characterManager);
    }

    // Particles
    for (const p of state.particles) {
      this._drawParticle(ctx, p);
    }

    // Daily BLACKOUT spotlight overlay (darkens world except glowing vision cone around runner)
    if (state.state === 'playing' && state.activeModifier?.blackout) {
      this._drawBlackoutOverlay(ctx, state.player);
    }

    // Floating score / status texts
    for (const ft of state.floatingTexts) {
      this._drawFloatingText(ctx, ft);
    }

    // Impact flash overlay
    if (state.flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255, 64, 140, ${state.flashAlpha})`;
      ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
    }

    // Subtle scanline vignette for crisp arcade depth
    this._drawVignette(ctx);

    ctx.restore();
  }

  _drawSkyAndSun(ctx, palette, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, WORLD.GROUND_Y);
    grad.addColorStop(0, palette.skyTop);
    grad.addColorStop(0.58, palette.skyMid);
    grad.addColorStop(1, palette.skyHorizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.GROUND_Y);

    // Twinkling stars
    for (const s of this.stars) {
      const alpha = 0.3 + 0.55 * (0.5 + 0.5 * Math.sin(time * 2.2 + s.twinkle));
      ctx.fillStyle = `rgba(220, 238, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Retro synthwave sun
    const sunX = WORLD.WIDTH * 0.72;
    const sunY = WORLD.GROUND_Y - 125;
    const sunR = 76;

    // Outer glow
    const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 2.2);
    glow.addColorStop(0, 'rgba(255, 42, 133, 0.25)');
    glow.addColorStop(1, 'rgba(255, 42, 133, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Sun disc clipped with horizontal synth slices
    ctx.save();
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.clip();

    const sunGrad = ctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
    sunGrad.addColorStop(0, palette.sunTop);
    sunGrad.addColorStop(1, palette.sunBottom);
    ctx.fillStyle = sunGrad;
    ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);

    // Cutout slices on lower half
    ctx.fillStyle = palette.skyHorizon;
    for (let i = 0; i < 5; i++) {
      const sliceY = sunY + 14 + i * 13;
      const sliceH = 2.5 + i * 1.1;
      ctx.fillRect(sunX - sunR, sliceY, sunR * 2, sliceH);
    }
    ctx.restore();
  }

  _drawParallaxCity(ctx, layer, offset, fillColor, windowAccent) {
    const total = layer.totalWidth;
    const shift = ((offset % total) + total) % total;

    for (let pass = -1; pass <= 1; pass++) {
      const baseOffset = pass * total - shift;
      for (const b of layer.items) {
        const bx = b.x + baseOffset;
        if (bx + b.w < -20 || bx > WORLD.WIDTH + 20) continue;

        const by = WORLD.GROUND_Y - b.h;
        ctx.fillStyle = fillColor;
        ctx.fillRect(bx, by, b.w, b.h);

        // Subtle roof highlight
        if (windowAccent) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
          ctx.fillRect(bx, by, b.w, 2);

          for (const win of b.windows) {
            ctx.fillStyle = win.bright ? windowAccent : 'rgba(130, 175, 255, 0.14)';
            ctx.globalAlpha = win.bright ? 0.32 : 1;
            ctx.fillRect(bx + win.ox, by + win.oy, 5, 8);
          }
          ctx.globalAlpha = 1;
        }
      }
    }
  }

  _drawPerspectiveGround(ctx, palette, scrollDistance) {
    const gy = WORLD.GROUND_Y;
    const gh = WORLD.HEIGHT - gy;

    // Ground base gradient
    const gGrad = ctx.createLinearGradient(0, gy, 0, WORLD.HEIGHT);
    gGrad.addColorStop(0, '#0b0e28');
    gGrad.addColorStop(1, '#040511');
    ctx.fillStyle = gGrad;
    ctx.fillRect(0, gy, WORLD.WIDTH, gh);

    // Horizontal perspective grid lines
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    for (let i = 1; i <= 5; i++) {
      const t = i / 5;
      const y = gy + Math.pow(t, 1.65) * gh;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD.WIDTH, y);
      ctx.stroke();
    }

    // Scrolling angled vertical lines
    const spacing = 64;
    const offset = scrollDistance % spacing;
    const vanishX = WORLD.WIDTH * 0.5;
    for (let x = -spacing * 4; x <= WORLD.WIDTH + spacing * 4; x += spacing) {
      const topX = x - offset;
      const bottomX = vanishX + (topX - vanishX) * 2.15;
      ctx.beginPath();
      ctx.moveTo(topX, gy);
      ctx.lineTo(bottomX, WORLD.HEIGHT);
      ctx.stroke();
    }

    // Glowing horizon floor neon rail
    ctx.save();
    ctx.shadowColor = palette.groundLine;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = palette.groundLine;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(WORLD.WIDTH, gy);
    ctx.stroke();
    ctx.restore();
  }

  _drawSpeedLines(ctx, state, palette) {
    const intensity = state.player.isDashing
      ? 0.55
      : Math.min(0.32, (state.speed - 560) / 450);

    ctx.strokeStyle = state.player.isDashing ? '#7ef9ff' : palette.primary;
    ctx.lineWidth = state.player.isDashing ? 2 : 1.2;

    for (const line of this.speedLines) {
      const x = ((line.x - state.scrollDistance * line.speedMul) % (WORLD.WIDTH + 160) + (WORLD.WIDTH + 160)) % (WORLD.WIDTH + 160) - 80;
      ctx.globalAlpha = intensity * 0.55;
      ctx.beginPath();
      ctx.moveTo(x, line.y);
      ctx.lineTo(x + line.len * (state.player.isDashing ? 1.5 : 1), line.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  _drawShard(ctx, shard, time) {
    const pulse = 1 + Math.sin(time * 9 + shard.phase) * 0.12;
    const r = shard.radius * pulse;

    ctx.save();
    ctx.translate(shard.x, shard.y);
    ctx.shadowColor = '#ffd166';
    ctx.shadowBlur = 14;

    // Outer diamond
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.25);
    ctx.lineTo(r * 0.85, 0);
    ctx.lineTo(0, r * 1.25);
    ctx.lineTo(-r * 0.85, 0);
    ctx.closePath();
    ctx.fill();

    // Inner bright core
    ctx.fillStyle = '#fff9db';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.65);
    ctx.lineTo(r * 0.42, 0);
    ctx.lineTo(0, r * 0.65);
    ctx.lineTo(-r * 0.42, 0);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  _drawObstacle(ctx, obs, time, palette) {
    ctx.save();

    if (obs.type === 'spike') {
      // Glowing cyber plasma spikes (1 or 2 triangles based on width)
      const count = obs.width > 48 ? 2 : 1;
      const singleW = obs.width / count;

      ctx.shadowColor = palette.accent;
      ctx.shadowBlur = 14;

      for (let i = 0; i < count; i++) {
        const sx = obs.x + i * singleW;
        const sy = obs.y;

        const grad = ctx.createLinearGradient(sx, sy, sx, sy + obs.height);
        grad.addColorStop(0, '#ff77b7');
        grad.addColorStop(1, palette.accent);
        ctx.fillStyle = grad;

        ctx.beginPath();
        ctx.moveTo(sx + singleW * 0.5, sy);
        ctx.lineTo(sx + singleW - 2, sy + obs.height);
        ctx.lineTo(sx + 2, sy + obs.height);
        ctx.closePath();
        ctx.fill();

        // Inner neon edge
        ctx.strokeStyle = '#ffd6eb';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    } else if (obs.type === 'barrier') {
      // Tall energy pylon
      ctx.shadowColor = palette.accent;
      ctx.shadowBlur = 16;

      // Dark metallic core
      ctx.fillStyle = '#1b0f2e';
      ctx.fillRect(obs.x, obs.y, obs.width, obs.height);

      // Glowing laser strips
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(obs.x + 1, obs.y + 1, obs.width - 2, obs.height - 2);

      // Hazard diagonal stripes
      ctx.fillStyle = palette.accent;
      const stripeCount = Math.floor(obs.height / 18);
      for (let i = 0; i < stripeCount; i++) {
        ctx.globalAlpha = 0.65 + 0.3 * Math.sin(time * 8 + i);
        ctx.fillRect(obs.x + 5, obs.y + 8 + i * 18, obs.width - 10, 5);
      }
      ctx.globalAlpha = 1;
    } else if (obs.type === 'drone') {
      const cx = obs.x + obs.width * 0.5;
      const cy = obs.y + obs.height * 0.5;

      ctx.shadowColor = '#ff2a85';
      ctx.shadowBlur = 16;

      // Hexagonal chassis
      ctx.fillStyle = '#1d1033';
      ctx.strokeStyle = '#ff2a85';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - 20, cy);
      ctx.lineTo(cx - 10, cy - 14);
      ctx.lineTo(cx + 10, cy - 14);
      ctx.lineTo(cx + 20, cy);
      ctx.lineTo(cx + 10, cy + 14);
      ctx.lineTo(cx - 10, cy + 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Rotating scanner eye
      const eyeOffset = Math.sin(time * 7 + obs.phase) * 5;
      ctx.fillStyle = '#ffde59';
      ctx.beginPath();
      ctx.arc(cx - 4 + eyeOffset * 0.4, cy, 5.5, 0, Math.PI * 2);
      ctx.fill();

      // Hover thruster jet underneath
      ctx.fillStyle = 'rgba(255, 42, 133, 0.55)';
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy + 14);
      ctx.lineTo(cx + 7, cy + 14);
      ctx.lineTo(cx, cy + 23 + Math.sin(time * 30) * 3);
      ctx.closePath();
      ctx.fill();
    } else if (obs.type === 'laserGate') {
      // High aerial laser beam between two emitter pods
      ctx.shadowColor = '#ff4d6d';
      ctx.shadowBlur = 18;

      // Vertical plasma beam
      const beamX = obs.x + obs.width * 0.5;
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(beamX, obs.y + 8);
      ctx.lineTo(beamX, obs.y + obs.height - 8);
      ctx.stroke();

      ctx.strokeStyle = '#fff0f3';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(beamX, obs.y + 8);
      ctx.lineTo(beamX, obs.y + obs.height - 8);
      ctx.stroke();

      // Top & bottom emitter caps
      ctx.fillStyle = '#25173d';
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = 2;
      ctx.fillRect(obs.x, obs.y, obs.width, 12);
      ctx.strokeRect(obs.x, obs.y, obs.width, 12);
      ctx.fillRect(obs.x, obs.y + obs.height - 12, obs.width, 12);
      ctx.strokeRect(obs.x, obs.y + obs.height - 12, obs.width, 12);
    } else if (obs.type === 'saw') {
      // Spinning cyber sawblade rolling along the ground
      const cx = obs.x + obs.width * 0.5;
      const cy = obs.y + obs.height * 0.5;
      const outerR = obs.width * 0.5;
      const innerR = outerR * 0.68;
      const teeth = 10;

      ctx.translate(cx, cy);
      ctx.rotate(obs.rotation);
      ctx.shadowColor = '#ff6b35';
      ctx.shadowBlur = 16;

      ctx.fillStyle = '#ff5722';
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const angle = (i * Math.PI) / teeth;
        const r = i % 2 === 0 ? outerR : innerR;
        const px = Math.cos(angle) * r;
        const py = Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner dark hub + glowing core
      ctx.fillStyle = '#1b0f2e';
      ctx.beginPath();
      ctx.arc(0, 0, innerR * 0.55, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (obs.type === 'mine') {
      // Oscillating plasma mine
      const cx = obs.x + obs.width * 0.5;
      const cy = obs.y + obs.height * 0.5;
      const r = obs.width * 0.34;
      const pulse = 1 + Math.sin(time * 10 + obs.phase) * 0.12;

      ctx.translate(cx, cy);
      ctx.rotate(obs.rotation);
      ctx.shadowColor = '#c77dff';
      ctx.shadowBlur = 18;

      // 8 energy spikes
      ctx.strokeStyle = '#ff4d9e';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r * 0.7), Math.sin(a) * (r * 0.7));
        ctx.lineTo(Math.cos(a) * (r * 1.55), Math.sin(a) * (r * 1.55));
        ctx.stroke();
      }

      // Metallic shell
      ctx.fillStyle = '#20103a';
      ctx.strokeStyle = '#c77dff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pulsing danger core
      ctx.fillStyle = '#ffde59';
      ctx.beginPath();
      ctx.arc(0, 0, 5.2 * pulse, 0, Math.PI * 2);
      ctx.fill();
    } else if (obs.type === 'splitGate') {
      // Dual laser barrier with a safe jump-through window in the middle
      const beamX = obs.x + obs.width * 0.5;
      const topBottom = obs.gapY;
      const bottomTop = obs.gapY + obs.gapHeight;
      const bottomEnd = obs.y + obs.height;

      const drawSegment = (y1, y2) => {
        if (y2 - y1 < 12) return;
        ctx.shadowColor = palette.accent;
        ctx.shadowBlur = 16;

        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(beamX, y1 + 6);
        ctx.lineTo(beamX, y2 - 6);
        ctx.stroke();

        ctx.strokeStyle = '#ffe5f1';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(beamX, y1 + 6);
        ctx.lineTo(beamX, y2 - 6);
        ctx.stroke();

        // Emitter caps at segment edges
        ctx.fillStyle = '#23133b';
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 2;
        ctx.fillRect(obs.x, y1, obs.width, 10);
        ctx.strokeRect(obs.x, y1, obs.width, 10);
        ctx.fillRect(obs.x, y2 - 10, obs.width, 10);
        ctx.strokeRect(obs.x, y2 - 10, obs.width, 10);
      };

      drawSegment(obs.y, topBottom);
      drawSegment(bottomTop, bottomEnd);

      // Subtle cyan guide brackets framing the safe gap
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 8;
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(obs.x + 2, topBottom + 4);
      ctx.lineTo(obs.x + obs.width - 2, topBottom + 4);
      ctx.moveTo(obs.x + 2, bottomTop - 4);
      ctx.lineTo(obs.x + obs.width - 2, bottomTop - 4);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  _drawBlackoutOverlay(ctx, player) {
    const cx = player.x + player.width * 0.5 + 85;
    const cy = player.y + player.height * 0.5;
    const grad = ctx.createRadialGradient(cx, cy, 115, cx, cy, 360);
    grad.addColorStop(0, 'rgba(4, 5, 16, 0)');
    grad.addColorStop(0.6, 'rgba(4, 5, 16, 0.72)');
    grad.addColorStop(1, 'rgba(3, 4, 12, 0.93)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
  }

  _drawPlayer(ctx, player, palette, time, characterManager) {
    const charId = characterManager ? characterManager.getSelectedId() : 'runner';
    const customImg = charId === 'photo' && characterManager ? characterManager.customImage : null;

    // 1. Dash afterimages
    for (const ghost of player.afterimages) {
      ctx.save();
      ctx.globalAlpha = ghost.alpha * 0.55;
      const cx = ghost.x + player.width * 0.5;
      const bottomY = ghost.y + player.height;
      ctx.translate(cx, bottomY);
      ctx.scale(ghost.scaleX, ghost.scaleY);
      ctx.fillStyle = '#00f0ff';
      if (charId === 'photo') {
        ctx.beginPath();
        ctx.arc(0, -player.height * 0.55, 17, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-player.width * 0.5, -player.height, player.width, player.height);
      }
      ctx.restore();
    }

    // 2. Flowing energy scarf ribbon
    ctx.save();
    ctx.strokeStyle = player.isDashing ? '#ffffff' : palette.accent;
    ctx.shadowColor = player.isDashing ? '#00f0ff' : palette.accent;
    ctx.shadowBlur = 12;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < player.scarfPoints.length - 1; i++) {
      const p1 = player.scarfPoints[i];
      const p2 = player.scarfPoints[i + 1];
      ctx.lineWidth = Math.max(1.5, 7 - i * 0.75);
      ctx.globalAlpha = 1 - i / player.scarfPoints.length;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Runner body with squash/stretch & dynamic tilt
    ctx.save();
    const cx = player.x + player.width * 0.5;
    const bottomY = player.y + player.height;
    ctx.translate(cx, bottomY);

    let tilt = 0.08;
    if (player.isDashing) tilt = 0.24;
    else if (!player.onGround) tilt = Math.max(-0.22, Math.min(0.28, player.vy * 0.00035));
    ctx.rotate(tilt);
    ctx.scale(player.scaleX, player.scaleY);

    const w = player.width;
    const h = player.height;

    // Phase-dash invulnerability aura
    if (player.isDashing) {
      ctx.save();
      ctx.strokeStyle = '#7ef9ff';
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 22;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-w * 0.65, -h - 7, w * 1.3, h + 12, 12);
      ctx.stroke();
      ctx.restore();
    }

    const stride = player.onGround ? Math.sin(player.runCycle) * 7 : 4;

    if (charId === 'photo' && customImg) {
      // Custom Photo Avatar: animated neon body/legs + circular photo head
      ctx.strokeStyle = '#d6f8ff';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-3, -12);
      ctx.lineTo(-5 - stride, -1);
      ctx.moveTo(3, -12);
      ctx.lineTo(5 + stride, -1);
      ctx.stroke();

      ctx.fillStyle = '#0f1733';
      ctx.strokeStyle = palette.primary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-9, -19, 18, 10, 4);
      ctx.fill();
      ctx.stroke();

      const headY = -34;
      const headR = 18;
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, headY, headR, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(customImg, -headR, headY - headR, headR * 2, headR * 2);
      ctx.restore();

      ctx.save();
      ctx.shadowColor = player.isDashing ? '#ffffff' : palette.primary;
      ctx.shadowBlur = 14;
      ctx.strokeStyle = player.isDashing ? '#ffffff' : palette.primary;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, headY, headR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      // Default Cyber Runner
      ctx.strokeStyle = '#d6f8ff';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-3, -14);
      ctx.lineTo(-5 - stride, -2);
      ctx.moveTo(3, -14);
      ctx.lineTo(5 + stride, -2);
      ctx.stroke();

      ctx.shadowColor = palette.primary;
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#0f1733';
      ctx.strokeStyle = player.isDashing ? '#ffffff' : palette.primary;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-w * 0.42, -h + 13, w * 0.84, 20, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#141e42';
      ctx.beginPath();
      ctx.roundRect(-w * 0.38, -h, w * 0.78, 17, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = player.isDashing ? '#ffffff' : '#00f0ff';
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 10;
      ctx.fillRect(0, -h + 4, w * 0.36, 6);
    }

    // Subtle mid-air jet boot glow when double-jumped
    if (!player.onGround && player.jumpsLeft === 0) {
      const flicker = 0.65 + 0.35 * Math.sin(time * 40);
      ctx.fillStyle = `rgba(0, 240, 255, ${flicker})`;
      ctx.beginPath();
      ctx.arc(0, 2, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawParticle(ctx, p) {
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;

    if (p.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
    }
    ctx.restore();
  }

  _drawFloatingText(ctx, ft) {
    ctx.save();
    ctx.globalAlpha = ft.alpha;
    ctx.font = `800 ${ft.size}px "Orbitron", sans-serif`;
    ctx.textAlign = 'center';
    ctx.shadowColor = ft.color;
    ctx.shadowBlur = 10;
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  _drawVignette(ctx) {
    const grad = ctx.createRadialGradient(
      WORLD.WIDTH * 0.5,
      WORLD.HEIGHT * 0.5,
      WORLD.WIDTH * 0.32,
      WORLD.WIDTH * 0.5,
      WORLD.HEIGHT * 0.5,
      WORLD.WIDTH * 0.68
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(3, 4, 14, 0.42)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
  }
}
