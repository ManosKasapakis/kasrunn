import {
  WORLD,
  Player,
  Obstacle,
  Shard,
  Particle,
  FloatingText,
} from './entities.js';
import { SECTOR_PALETTES } from './renderer.js';
import { getDailyInfo, getTodayKey } from './daily.js';

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export class GameEngine {
  constructor({ renderer, audio, characterManager, onHudUpdate, onStateChange }) {
    this.renderer = renderer;
    this.audio = audio;
    this.characterManager = characterManager;
    this.onHudUpdate = onHudUpdate;
    this.onStateChange = onStateChange;

    this.player = new Player();
    this.state = 'menu'; // 'menu' | 'playing' | 'paused' | 'gameover'
    this.mode = 'endless'; // 'endless' | 'daily'
    this.dailyKey = getTodayKey();
    this.activeModifier = null;
    this.rng = Math.random;

    this.bestScore = Number(localStorage.getItem('neon_dash_best') || 0);
    this.time = 0;
    this.scrollDistance = 0;

    this.obstacles = [];
    this.shards = [];
    this.particles = [];
    this.floatingTexts = [];

    this._resetRunData();
    this.lastFrameTime = 0;
    this.rafId = null;
  }

  getBestForMode(mode = this.mode) {
    if (mode === 'daily') {
      const key = `neon_dash_daily_best_${getTodayKey()}`;
      return Number(localStorage.getItem(key) || 0);
    }
    return this.bestScore;
  }

  _saveBestForMode(score, mode = this.mode) {
    if (mode === 'daily') {
      const key = `neon_dash_daily_best_${this.dailyKey}`;
      localStorage.setItem(key, String(score));
    } else {
      this.bestScore = score;
      localStorage.setItem('neon_dash_best', String(score));
    }
  }

  _resetRunData() {
    this.player.reset();
    this.obstacles = [];
    this.shards = [];
    this.particles = [];
    this.floatingTexts = [];

    if (this.mode === 'daily') {
      const daily = getDailyInfo();
      this.dailyKey = daily.dayKey;
      this.activeModifier = daily.modifier;
      this.rng = daily.createRng();
      this.baseSpeed = daily.modifier.speedStart;
    } else {
      this.activeModifier = null;
      this.rng = Math.random;
      this.baseSpeed = 395;
    }

    this.speed = this.baseSpeed;
    this.distanceMeters = 0;
    this.score = 0;
    this.shardsCollected = 0;
    this.combo = 1;
    this.maxCombo = 1;
    this.comboTimer = 0;
    this.comboDuration = 4.6;
    this.sector = 1;
    this.isNewBest = false;

    this.spawnTimer = 0.75;
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.shakeDuration = 0.25;
    this.shakeIntensity = 0;
    this.flashAlpha = 0;
  }

  startLoop() {
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(rawDt, 0.05);

      this.update(dt);
      this.renderer.render(this);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  startRun(mode = this.mode) {
    this.mode = mode === 'daily' ? 'daily' : 'endless';
    this._resetRunData();
    this.state = 'playing';
    this.audio.startMusic();
    this.audio.setMusicDuck(false);

    if (this.mode === 'daily' && this.activeModifier) {
      this.floatingTexts.push(
        new FloatingText({
          x: WORLD.WIDTH * 0.5,
          y: 160,
          text: `DAILY // ${this.activeModifier.name}`,
          color: this.activeModifier.accent,
          size: 19,
        })
      );
    }

    this.onStateChange('playing', this.getSummary());
    this._emitHud();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.audio.setMusicDuck(true);
    this.onStateChange('paused', this.getSummary());
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.audio.setMusicDuck(false);
    this.lastFrameTime = performance.now();
    this.onStateChange('playing', this.getSummary());
  }

  returnToMenu() {
    this._resetRunData();
    this.state = 'menu';
    this.audio.setMusicDuck(true);
    this.onStateChange('menu', this.getSummary());
  }

  triggerJump() {
    if (this.state !== 'playing') return;
    this.player.queueJump();
  }

  releaseJump() {
    if (this.state !== 'playing') return;
    this.player.cutJumpVelocity();
  }

  triggerSlam() {
    if (this.state !== 'playing') return;
    if (this.player.triggerSlam()) {
      this._spawnBurst(this.player.x + 17, this.player.y + 10, '#00f0ff', 7, 150);
    }
  }

  triggerDash() {
    if (this.state !== 'playing') return;
    if (this.player.triggerDash()) {
      this.audio.playDash();
      this._triggerShake(5, 0.14);
      this._spawnBurst(this.player.x + 8, this.player.y + 22, '#00f0ff', 14, 240);
    }
  }

  update(dt) {
    this.time += dt;

    if (this.state === 'menu') {
      this.scrollDistance += 170 * dt;
      this.player.update(dt, 170, {});
      return;
    }

    if (this.state === 'paused') {
      return;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.4);
    }

    this._updateEffects(dt);

    if (this.state === 'gameover') {
      this.scrollDistance += this.speed * 0.12 * dt;
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      if (this.hitstopTimer <= 0) {
        this._finalizeGameOver();
      }
      return;
    }

    // Progressive speed curve: keeps ramping faster and harder as you survive longer
    const startSpeed = this.activeModifier ? this.activeModifier.speedStart : 395;
    const maxSpeed = this.activeModifier?.id === 'turbo' ? 880 : 820;
    const rampRate = this.mode === 'endless' ? 0.27 : 0.24;
    const targetBaseSpeed = Math.min(maxSpeed, startSpeed + this.distanceMeters * rampRate);
    this.baseSpeed += (targetBaseSpeed - this.baseSpeed) * Math.min(1, dt * 3);
    this.speed = this.player.isDashing ? this.baseSpeed * 1.55 : this.baseSpeed;

    // Distance & score accumulation
    const movePx = this.speed * dt;
    this.scrollDistance += movePx;
    this.distanceMeters += movePx / 26;
    this.score += (movePx / 12) * this.combo;

    // Sector progression every 420 meters (up to Sector 4)
    const nextSector = Math.min(4, Math.floor(this.distanceMeters / 420) + 1);
    if (nextSector > this.sector) {
      this.sector = nextSector;
      const pal = SECTOR_PALETTES[this.sector - 1];
      this.audio.playSectorUp();
      this._triggerShake(6, 0.2);
      this.floatingTexts.push(
        new FloatingText({
          x: WORLD.WIDTH * 0.5,
          y: 165,
          text: pal.name,
          color: pal.primary,
          size: 20,
        })
      );
    }

    // Combo decay timer
    if (this.combo > 1) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.comboTimer = 0;
      }
    }

    // Update Player with active modifier physics
    const physicsOpts = this.activeModifier
      ? {
          gravityMul: this.activeModifier.gravityMul,
          jumpMul: this.activeModifier.jumpMul,
          dashRechargeMul: this.activeModifier.dashRechargeMul,
        }
      : {};

    this.player.update(
      dt,
      this.speed,
      {
        onJump: (isDouble) => {
          if (isDouble) {
            this.audio.playDoubleJump();
            this._spawnBurst(this.player.x + 17, this.player.y + 42, '#00f0ff', 12, 200);
          } else {
            this.audio.playJump();
            this._spawnBurst(this.player.x + 17, WORLD.GROUND_Y - 2, '#9bf6ff', 7, 130);
          }
        },
        onLand: (wasSlam) => {
          if (wasSlam) {
            this.audio.playSlam();
            this._triggerShake(8, 0.18);
            this._spawnBurst(this.player.x + 17, WORLD.GROUND_Y - 3, '#ff2a85', 16, 260);
          } else {
            this._spawnBurst(this.player.x + 17, WORLD.GROUND_Y - 2, '#7ef9ff', 5, 90);
          }
        },
      },
      physicsOpts
    );

    // Subtle ground running sparks
    if (this.player.onGround && Math.random() < dt * 20) {
      this.particles.push(
        new Particle({
          x: this.player.x + 6,
          y: WORLD.GROUND_Y - 2,
          vx: -this.speed * 0.45 - Math.random() * 60,
          vy: -25 - Math.random() * 55,
          size: 2 + Math.random() * 2.5,
          color: '#00f0ff',
          life: 0.24 + Math.random() * 0.16,
          gravity: 220,
        })
      );
    }

    // Spawn obstacle & shard patterns
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this._spawnPattern();
    }

    // Update & check Shards
    const pBox = this.player.getHitbox();
    const pCenterX = pBox.x + pBox.w * 0.5;
    const pCenterY = pBox.y + pBox.h * 0.5;

    for (let i = this.shards.length - 1; i >= 0; i--) {
      const shard = this.shards[i];
      shard.update(dt, this.speed, this.time);

      const dx = shard.x - pCenterX;
      const dy = shard.y - pCenterY;
      if (dx * dx + dy * dy <= 31 * 31) {
        this._collectShard(shard);
        this.shards.splice(i, 1);
        continue;
      }

      if (shard.isOffscreen()) {
        this.shards.splice(i, 1);
      }
    }

    // Update & check Obstacles
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.update(dt, this.speed, this.time);

      if (obs.type === 'saw' && Math.random() < dt * 18) {
        this.particles.push(
          new Particle({
            x: obs.x + obs.width * 0.75,
            y: WORLD.GROUND_Y - 2,
            vx: 60 + Math.random() * 90,
            vy: -40 - Math.random() * 80,
            size: 2.5,
            color: '#ffd166',
            life: 0.22,
            gravity: 340,
          })
        );
      }

      const hitboxes = obs.getHitboxes();
      let collided = false;
      for (const oBox of hitboxes) {
        if (rectsOverlap(pBox, oBox)) {
          collided = true;
          break;
        }
      }

      if (collided) {
        if (this.player.isDashing) {
          if (!obs.phased) {
            obs.phased = true;
            const bonus = 75 * this.combo;
            this.score += bonus;
            this.audio.playNearMiss();
            this._spawnBurst(obs.x + obs.width * 0.5, obs.y + obs.height * 0.5, '#00f0ff', 14, 240);
            this.floatingTexts.push(
              new FloatingText({
                x: this.player.x + 24,
                y: this.player.y - 14,
                text: `PHASED +${bonus}`,
                color: '#00f0ff',
                size: 14,
              })
            );
          }
        } else {
          this._triggerCrash();
          break;
        }
      } else if (!obs.nearMissed && !obs.phased) {
        for (const oBox of hitboxes) {
          const horizontalGap = pBox.x - (oBox.x + oBox.w);
          if (horizontalGap > 0 && horizontalGap < 26) {
            const verticalDist = Math.min(
              Math.abs(pBox.y + pBox.h - oBox.y),
              Math.abs(oBox.y + oBox.h - pBox.y)
            );
            if (verticalDist < 42) {
              obs.nearMissed = true;
              const bonus = 50 * this.combo;
              this.score += bonus;
              this.audio.playNearMiss();
              this.floatingTexts.push(
                new FloatingText({
                  x: this.player.x + 20,
                  y: this.player.y - 16,
                  text: `CLOSE CALL +${bonus}`,
                  color: '#ff6ea9',
                  size: 13,
                })
              );
              break;
            }
          }
        }
      }

      if (obs.isOffscreen()) {
        this.obstacles.splice(i, 1);
      }
    }

    this._emitHud();
  }

  _collectShard(shard) {
    this.shardsCollected += 1;
    this.combo = Math.min(5, this.combo + 1);
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboTimer = this.comboDuration;

    const shardMul = this.activeModifier ? this.activeModifier.shardBonusMul : 1;
    const points = Math.round(40 * this.combo * shardMul);
    this.score += points;
    this.player.addDashEnergy(22);

    this.audio.playShard(this.combo);
    this._spawnBurst(shard.x, shard.y, '#ffd166', 10, 170);
    this.floatingTexts.push(
      new FloatingText({
        x: shard.x,
        y: shard.y - 12,
        text: `+${points}`,
        color: '#ffd166',
        size: 13,
      })
    );
  }

  _pickPatternIndex() {
    const r = this.rng;
    const bias = this.activeModifier?.patternBias;
    if (bias === 'saws' && r() < 0.55) {
      const sawPool = [2, 4, 8];
      return sawPool[Math.floor(r() * sawPool.length)];
    }
    if (bias === 'gates' && r() < 0.55) {
      const gatePool = [1, 5, 7, 9];
      return gatePool[Math.floor(r() * gatePool.length)];
    }
    const maxPattern = this.sector === 1 ? 6 : this.sector === 2 ? 8 : 10;
    return Math.floor(r() * maxPattern);
  }

  _spawnPattern() {
    const r = this.rng;
    const x0 = WORLD.WIDTH + 70;
    const gy = WORLD.GROUND_Y;
    const pick = this._pickPatternIndex();
    const phaseVal = () => r() * Math.PI * 2;

    let extraCooldown = 0;

    switch (pick) {
      case 0: {
        const w = r() > 0.45 ? 58 : 36;
        this.obstacles.push(new Obstacle({ type: 'spike', x: x0, width: w, height: 44, y: gy - 44, phase: phaseVal() }));
        this.shards.push(new Shard(x0 - 25, gy - 76));
        this.shards.push(new Shard(x0 + w * 0.5, gy - 115));
        this.shards.push(new Shard(x0 + w + 28, gy - 76));
        break;
      }
      case 1: {
        const h = 76 + r() * 14;
        this.obstacles.push(new Obstacle({ type: 'barrier', x: x0, width: 30, height: h, y: gy - h, phase: phaseVal() }));
        this.shards.push(new Shard(x0 + 15, gy - h - 55));
        this.shards.push(new Shard(x0 + 62, gy - h - 38));
        break;
      }
      case 2: {
        this.obstacles.push(new Obstacle({ type: 'saw', x: x0 + 30, width: 44, height: 44, y: gy - 40, phase: phaseVal() }));
        this.shards.push(new Shard(x0 + 10, gy - 98));
        this.shards.push(new Shard(x0 + 54, gy - 116));
        extraCooldown = 0.14;
        break;
      }
      case 3: {
        this.obstacles.push(new Obstacle({ type: 'drone', x: x0, width: 44, height: 32, y: gy - 104, phase: phaseVal() }));
        this.shards.push(new Shard(x0 + 22, gy - 26));
        this.shards.push(new Shard(x0 + 64, gy - 26));
        break;
      }
      case 4: {
        this.obstacles.push(new Obstacle({ type: 'mine', x: x0, width: 38, height: 38, y: gy - 108, phase: phaseVal() }));
        this.shards.push(new Shard(x0 + 19, gy - 28));
        this.shards.push(new Shard(x0 + 19, gy - 185));
        break;
      }
      case 5: {
        const gapHeight = 104;
        const gapY = gy - 154;
        this.obstacles.push(
          new Obstacle({
            type: 'splitGate',
            x: x0,
            width: 26,
            height: 255,
            y: gy - 255,
            gapY,
            gapHeight,
            phase: phaseVal(),
          })
        );
        this.shards.push(new Shard(x0 + 13, gapY + gapHeight * 0.5));
        this.shards.push(new Shard(x0 + 62, gapY + gapHeight * 0.5));
        extraCooldown = 0.2;
        break;
      }
      case 6: {
        const gap = Math.max(210, this.speed * 0.52);
        this.obstacles.push(new Obstacle({ type: 'spike', x: x0, width: 38, height: 44, y: gy - 44, phase: phaseVal() }));
        this.obstacles.push(new Obstacle({ type: 'spike', x: x0 + gap, width: 42, height: 46, y: gy - 46, phase: phaseVal() }));
        this.shards.push(new Shard(x0 + gap * 0.5, gy - 95));
        extraCooldown = 0.35;
        break;
      }
      case 7: {
        this.obstacles.push(new Obstacle({ type: 'laserGate', x: x0, width: 26, height: 92, y: gy - 166, phase: phaseVal() }));
        this.shards.push(new Shard(x0 + 13, gy - 26));
        this.shards.push(new Shard(x0 + 55, gy - 26));
        this.shards.push(new Shard(x0 + 97, gy - 26));
        break;
      }
      case 8: {
        const gap = Math.max(245, this.speed * 0.54);
        this.obstacles.push(new Obstacle({ type: 'saw', x: x0 + 20, width: 44, height: 44, y: gy - 40, phase: phaseVal() }));
        this.obstacles.push(new Obstacle({ type: 'mine', x: x0 + gap, width: 38, height: 38, y: gy - 112, phase: phaseVal() }));
        this.shards.push(new Shard(x0 + gap * 0.5, gy - 125));
        extraCooldown = 0.4;
        break;
      }
      default: {
        const gap = Math.max(255, this.speed * 0.55);
        this.obstacles.push(new Obstacle({ type: 'spike', x: x0, width: 52, height: 44, y: gy - 44, phase: phaseVal() }));
        this.shards.push(new Shard(x0 + gap * 0.48, gy - 126));
        const gapHeight = 104;
        const gapY = gy - 156;
        this.obstacles.push(
          new Obstacle({
            type: 'splitGate',
            x: x0 + gap,
            width: 26,
            height: 255,
            y: gy - 255,
            gapY,
            gapHeight,
            phase: phaseVal(),
          })
        );
        this.shards.push(new Shard(x0 + gap + 13, gapY + gapHeight * 0.5));
        extraCooldown = 0.46;
        break;
      }
    }

    const baseDelay = Math.max(0.72, 1.48 - (this.speed - 395) * 0.00145);
    this.spawnTimer = baseDelay + r() * 0.32 + extraCooldown;
  }

  _triggerCrash() {
    this.player.alive = false;
    this.hitstopTimer = 0.08;
    this.flashAlpha = 0.45;
    this.audio.playCrash();
    this._triggerShake(16, 0.36);

    const cx = this.player.x + this.player.width * 0.5;
    const cy = this.player.y + this.player.height * 0.5;
    this._spawnBurst(cx, cy, '#00f0ff', 22, 340);
    this._spawnBurst(cx, cy, '#ff2a85', 18, 290);
    this._spawnBurst(cx, cy, '#ffd166', 10, 220);
  }

  _finalizeGameOver() {
    const finalScore = Math.floor(this.score);
    const prevBest = this.getBestForMode(this.mode);
    if (finalScore > prevBest) {
      this._saveBestForMode(finalScore, this.mode);
      this.isNewBest = true;
    }
    this.state = 'gameover';
    this.audio.setMusicDuck(true);
    this.onStateChange('gameover', this.getSummary());
  }

  _triggerShake(intensity, duration) {
    this.shakeIntensity = intensity;
    this.shakeDuration = duration;
    this.shakeTimer = duration;
  }

  _spawnBurst(x, y, color, count, maxSpeed) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 50 + Math.random() * maxSpeed;
      this.particles.push(
        new Particle({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40,
          size: 3 + Math.random() * 4.5,
          color,
          life: 0.32 + Math.random() * 0.34,
          gravity: 480,
          shape: Math.random() > 0.4 ? 'square' : 'circle',
        })
      );
    }
  }

  _updateEffects(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      this.particles[i].update(dt);
      if (this.particles[i].life <= 0) {
        this.particles.splice(i, 1);
      }
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      this.floatingTexts[i].update(dt);
      if (this.floatingTexts[i].life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  getSummary() {
    const modeBest = this.getBestForMode(this.mode);
    return {
      mode: this.mode,
      dailyKey: this.dailyKey,
      modifierName: this.activeModifier ? this.activeModifier.name : null,
      score: Math.floor(this.score),
      bestScore: Math.max(modeBest, Math.floor(this.score)),
      distance: Math.floor(this.distanceMeters),
      shards: this.shardsCollected,
      maxCombo: this.maxCombo,
      sector: this.sector,
      isNewBest: this.isNewBest,
    };
  }

  _emitHud() {
    const pal = SECTOR_PALETTES[Math.min(this.sector - 1, SECTOR_PALETTES.length - 1)];
    const modeBest = this.getBestForMode(this.mode);
    this.onHudUpdate({
      mode: this.mode,
      modifierName: this.activeModifier ? this.activeModifier.name : null,
      score: Math.floor(this.score),
      bestScore: Math.max(modeBest, Math.floor(this.score)),
      combo: this.combo,
      comboRatio: this.combo > 1 ? Math.max(0, this.comboTimer / this.comboDuration) : 0,
      dashEnergy: this.player.dashEnergy,
      isDashing: this.player.isDashing,
      sectorLabel: this.mode === 'daily' && this.activeModifier
        ? `DAILY · ${this.activeModifier.name}`
        : pal.shortName,
    });
  }
}
