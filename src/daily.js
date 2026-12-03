/**
 * Deterministic Daily Challenge seed & rotating daily modifiers.
 * Changes automatically every day at 00:00 UTC.
 */

export const DAILY_MODIFIERS = [
  {
    id: 'low_gravity',
    name: 'LOW GRAVITY',
    tag: 'FLOATY JUMPS',
    accent: '#7ef9ff',
    gravityMul: 0.68,
    jumpMul: 0.9,
    speedStart: 400,
    dashRechargeMul: 1,
    shardBonusMul: 1,
    blackout: false,
    patternBias: null,
  },
  {
    id: 'turbo',
    name: 'TURBO',
    tag: 'HIGH SPEED',
    accent: '#ff6b35',
    gravityMul: 1.08,
    jumpMul: 1.03,
    speedStart: 525,
    dashRechargeMul: 1.25,
    shardBonusMul: 1,
    blackout: false,
    patternBias: null,
  },
  {
    id: 'hyper_dash',
    name: 'HYPER DASH',
    tag: '2X DASH RECHARGE',
    accent: '#00f0ff',
    gravityMul: 1,
    jumpMul: 1,
    speedStart: 430,
    dashRechargeMul: 2.1,
    shardBonusMul: 1,
    blackout: false,
    patternBias: 'gates',
  },
  {
    id: 'saw_storm',
    name: 'SAW STORM',
    tag: 'SAWS & MINES',
    accent: '#ff2a85',
    gravityMul: 1,
    jumpMul: 1,
    speedStart: 420,
    dashRechargeMul: 1.15,
    shardBonusMul: 1,
    blackout: false,
    patternBias: 'saws',
  },
  {
    id: 'blackout',
    name: 'BLACKOUT',
    tag: 'SPOTLIGHT VISION',
    accent: '#c77dff',
    gravityMul: 1,
    jumpMul: 1,
    speedStart: 390,
    dashRechargeMul: 1.1,
    shardBonusMul: 1.25,
    blackout: true,
    patternBias: null,
  },
  {
    id: 'shard_rush',
    name: 'SHARD RUSH',
    tag: '2X SHARD POINTS',
    accent: '#ffd166',
    gravityMul: 1,
    jumpMul: 1,
    speedStart: 440,
    dashRechargeMul: 1.1,
    shardBonusMul: 2,
    blackout: false,
    patternBias: null,
  },
];

export function getTodayKey() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Mulberry32 deterministic PRNG returning values in [0, 1).
 */
export function createSeededRng(seedStr) {
  let a = hashString(seedStr) || 1;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDailyInfo(dayKey = getTodayKey()) {
  const seed = hashString(`kasrunn-daily-${dayKey}`);
  const modifier = DAILY_MODIFIERS[seed % DAILY_MODIFIERS.length];
  return {
    dayKey,
    modifier,
    createRng: () => createSeededRng(`kasrunn-track-${dayKey}`),
  };
}

export function getTimeUntilDailyReset() {
  const now = new Date();
  const next = new Date(Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0, 0, 0
  ));
  const diffMs = Math.max(0, next.getTime() - now.getTime());
  const totalSec = Math.floor(diffMs / 1000);
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}
