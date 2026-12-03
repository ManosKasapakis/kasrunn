export const WORLD = {
  WIDTH: 960,
  HEIGHT: 540,
  GROUND_Y: 438,
};

export class Player {
  constructor() {
    this.width = 34;
    this.height = 44;
    this.baseX = 165;
    this.reset();
  }

  reset() {
    this.x = this.baseX;
    this.y = WORLD.GROUND_Y - this.height;
    this.vy = 0;
    this.onGround = true;
    this.jumpsLeft = 2;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;

    // Slam
    this.isSlamming = false;

    // Phase Dash
    this.dashEnergy = 100;
    this.dashTimer = 0;
    this.dashDuration = 0.24;
    this.dashRechargeRate = 34; // per second (~2.9s full recharge)

    // Visual juice
    this.scaleX = 1;
    this.scaleY = 1;
    this.runCycle = 0;
    this.afterimages = [];
    this.afterimageTimer = 0;
    this.scarfPoints = [];
    for (let i = 0; i < 8; i++) {
      this.scarfPoints.push({ x: this.x - i * 8, y: this.y + 14 });
    }
    this.alive = true;
  }

  get isDashing() {
    return this.dashTimer > 0;
  }

  get canDash() {
    return this.dashEnergy >= 100 && !this.isDashing && this.alive;
  }

  queueJump() {
    this.jumpBufferTimer = 0.11;
  }

  cutJumpVelocity() {
    if (this.vy < -320 && !this.isDashing) {
      this.vy *= 0.62;
    }
  }

  triggerSlam() {
    if (!this.onGround && !this.isDashing && !this.isSlamming && this.alive) {
      this.isSlamming = true;
      this.vy = 1150;
      this.scaleX = 0.78;
      this.scaleY = 1.32;
      return true;
    }
    return false;
  }

  triggerDash() {
    if (!this.canDash) return false;
    this.dashEnergy = 0;
    this.dashTimer = this.dashDuration;
    this.isSlamming = false;
    this.vy = 0;
    this.scaleX = 1.35;
    this.scaleY = 0.75;
    return true;
  }

  addDashEnergy(amount) {
    this.dashEnergy = Math.min(100, this.dashEnergy + amount);
  }

  getHitbox() {
    // Slightly inset hitbox for crisp, fair near-misses
    return {
      x: this.x + 6,
      y: this.y + 5,
      w: this.width - 12,
      h: this.height - 8,
    };
  }

  update(dt, worldSpeed, callbacks, physicsOpts = {}) {
    if (!this.alive) return;

    const gravityMul = physicsOpts.gravityMul ?? 1;
    const jumpMul = physicsOpts.jumpMul ?? 1;
    const dashRechargeMul = physicsOpts.dashRechargeMul ?? 1;

    // Recharge dash energy
    if (!this.isDashing && this.dashEnergy < 100) {
      this.dashEnergy = Math.min(100, this.dashEnergy + this.dashRechargeRate * dashRechargeMul * dt);
    }

    // Timers
    if (this.onGround) {
      this.coyoteTimer = 0.09;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Consume buffered jump
    if (this.jumpBufferTimer > 0 && !this.isDashing) {
      if (this.coyoteTimer > 0) {
        // Primary jump
        this.vy = -760 * jumpMul;
        this.onGround = false;
        this.coyoteTimer = 0;
        this.jumpsLeft = 1;
        this.jumpBufferTimer = 0;
        this.isSlamming = false;
        this.scaleX = 0.8;
        this.scaleY = 1.24;
        callbacks.onJump?.(false);
      } else if (this.jumpsLeft > 0) {
        // Double jump
        this.vy = -685 * jumpMul;
        this.jumpsLeft -= 1;
        this.jumpBufferTimer = 0;
        this.isSlamming = false;
        this.scaleX = 0.78;
        this.scaleY = 1.26;
        callbacks.onJump?.(true);
      }
    }

    // Dash motion vs gravity
    if (this.isDashing) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      this.vy = 0;
      // Push runner slightly forward visually during dash
      this.x += (this.baseX + 46 - this.x) * Math.min(1, dt * 18);

      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = 0.028;
        this.afterimages.push({
          x: this.x,
          y: this.y,
          scaleX: this.scaleX,
          scaleY: this.scaleY,
          alpha: 0.72,
        });
      }
    } else {
      // Ease back to base X
      this.x += (this.baseX - this.x) * Math.min(1, dt * 8);

      // Gravity
      const gravity = (this.isSlamming ? 3200 : 2350) * gravityMul;
      this.vy += gravity * dt;
      this.y += this.vy * dt;

      // Ground collision
      const groundTop = WORLD.GROUND_Y - this.height;
      if (this.y >= groundTop) {
        const wasInAir = !this.onGround;
        const wasSlam = this.isSlamming;
        this.y = groundTop;
        this.vy = 0;
        this.onGround = true;
        this.jumpsLeft = 2;
        this.isSlamming = false;

        if (wasInAir) {
          this.scaleX = wasSlam ? 1.42 : 1.2;
          this.scaleY = wasSlam ? 0.65 : 0.84;
          callbacks.onLand?.(wasSlam);
        }
      } else {
        this.onGround = false;
      }
    }

    // Relax squash & stretch
    this.scaleX += (1 - this.scaleX) * Math.min(1, dt * 14);
    this.scaleY += (1 - this.scaleY) * Math.min(1, dt * 14);

    // Run cycle animation
    if (this.onGround) {
      this.runCycle += dt * (worldSpeed * 0.032);
    }

    // Update afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const ghost = this.afterimages[i];
      ghost.x -= worldSpeed * dt * 0.65;
      ghost.alpha -= dt * 2.8;
      if (ghost.alpha <= 0) {
        this.afterimages.splice(i, 1);
      }
    }

    // Update glowing energy scarf trail
    const anchorX = this.x + 4;
    const anchorY = this.y + 13;
    this.scarfPoints[0].x = anchorX;
    this.scarfPoints[0].y = anchorY;
    for (let i = 1; i < this.scarfPoints.length; i++) {
      const prev = this.scarfPoints[i - 1];
      const pt = this.scarfPoints[i];
      pt.x -= worldSpeed * dt * 0.92;
      pt.x += (prev.x - 8 - pt.x) * Math.min(1, dt * 24);
      const wave = Math.sin(this.runCycle * 1.4 - i * 0.7) * 2.2;
      pt.y += (prev.y + wave - pt.y) * Math.min(1, dt * 18);
    }
  }
}

export class Obstacle {
  constructor({ type, x, width, height, y, gapY = 0, gapHeight = 0, phase = null }) {
    this.type = type; // 'spike' | 'barrier' | 'drone' | 'laserGate' | 'saw' | 'mine' | 'splitGate'
    this.x = x;
    this.width = width;
    this.height = height;
    this.baseY = y;
    this.y = y;
    this.gapY = gapY; // For splitGate: top of the safe pass-through gap
    this.gapHeight = gapHeight; // For splitGate: height of the safe gap
    this.phase = phase !== null ? phase : Math.random() * Math.PI * 2;
    this.rotation = 0;
    this.nearMissed = false;
    this.phased = false;
  }

  update(dt, worldSpeed, time) {
    const speedMul = this.type === 'saw' ? 1.16 : 1;
    this.x -= worldSpeed * speedMul * dt;

    if (this.type === 'drone') {
      this.y = this.baseY + Math.sin(time * 5.2 + this.phase) * 9;
    } else if (this.type === 'mine') {
      this.y = this.baseY + Math.sin(time * 3.6 + this.phase) * 32;
      this.rotation += dt * 2.4;
    } else if (this.type === 'saw') {
      this.rotation -= dt * 11;
    }
  }

  getHitboxes() {
    if (this.type === 'splitGate') {
      const topH = Math.max(0, this.gapY - this.y);
      const bottomY = this.gapY + this.gapHeight;
      const bottomH = Math.max(0, this.y + this.height - bottomY);
      const boxes = [];
      if (topH > 6) {
        boxes.push({ x: this.x + 5, y: this.y + 4, w: Math.max(10, this.width - 10), h: topH - 6 });
      }
      if (bottomH > 6) {
        boxes.push({ x: this.x + 5, y: bottomY + 4, w: Math.max(10, this.width - 10), h: bottomH - 6 });
      }
      return boxes;
    }

    if (this.type === 'spike') {
      return [
        {
          x: this.x + 8,
          y: this.y + 10,
          w: Math.max(10, this.width - 16),
          h: this.height - 10,
        },
      ];
    }

    if (this.type === 'saw' || this.type === 'mine') {
      return [
        {
          x: this.x + 8,
          y: this.y + 8,
          w: Math.max(10, this.width - 16),
          h: Math.max(10, this.height - 16),
        },
      ];
    }

    return [
      {
        x: this.x + 5,
        y: this.y + 5,
        w: Math.max(10, this.width - 10),
        h: Math.max(10, this.height - 10),
      },
    ];
  }

  isOffscreen() {
    return this.x + this.width < -60;
  }
}

export class Shard {
  constructor(x, y) {
    this.x = x;
    this.baseY = y;
    this.y = y;
    this.radius = 10;
    this.phase = Math.random() * Math.PI * 2;
    this.collected = false;
  }

  update(dt, worldSpeed, time) {
    this.x -= worldSpeed * dt;
    this.y = this.baseY + Math.sin(time * 6 + this.phase) * 5;
  }

  isOffscreen() {
    return this.x < -40;
  }
}

export class Particle {
  constructor({ x, y, vx, vy, size, color, life, gravity = 0, shape = 'square' }) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.size = size;
    this.color = color;
    this.life = life;
    this.maxLife = life;
    this.gravity = gravity;
    this.shape = shape;
  }

  update(dt) {
    this.life -= dt;
    this.vy += this.gravity * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
  }

  get alpha() {
    return Math.max(0, this.life / this.maxLife);
  }
}

export class FloatingText {
  constructor({ x, y, text, color = '#ffd166', size = 15 }) {
    this.x = x;
    this.y = y;
    this.text = text;
    this.color = color;
    this.size = size;
    this.life = 0.85;
    this.maxLife = 0.85;
  }

  update(dt) {
    this.life -= dt;
    this.y -= 52 * dt;
  }

  get alpha() {
    return Math.max(0, Math.min(1, (this.life / this.maxLife) * 1.4));
  }
}
