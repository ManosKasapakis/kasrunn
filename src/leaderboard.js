import { SUPABASE_CONFIG } from './config.js';
import { getTodayKey } from './daily.js';

const STORAGE_BOARD_KEY = 'neon_dash_leaderboard_v1';
const STORAGE_NAME_KEY = 'neon_dash_player_name';
const STORAGE_MY_IDS_KEY = 'neon_dash_my_run_ids_v1';
const MAX_ENTRIES = 10;

const PUBLIC_COLUMNS = 'id,name,score,distance,sector,created_at';

export class Leaderboard {
  constructor() {
    this.apiUrl = (SUPABASE_CONFIG.url || '').replace(/\/+$/, '');
    this.apiKey = (SUPABASE_CONFIG.anonKey || '').trim();
    this.onlineConfigured = Boolean(this.apiUrl && this.apiKey);

    this.isOnlineSynced = false;
    this.playerName = localStorage.getItem(STORAGE_NAME_KEY) || '';
    this.myRunIds = this._loadMyRunIds();
    this.entries = this._loadLocal();
  }

  get isOnline() {
    return this.onlineConfigured;
  }

  _headers(extra = {}) {
    const headers = {
      apikey: this.apiKey,
      'Content-Type': 'application/json',
      ...extra,
    };
    if (this.apiKey.startsWith('eyJ')) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }
    return headers;
  }

  _loadMyRunIds() {
    try {
      const raw = localStorage.getItem(STORAGE_MY_IDS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  }

  _saveMyRunIds() {
    const arr = Array.from(this.myRunIds).slice(-60);
    localStorage.setItem(STORAGE_MY_IDS_KEY, JSON.stringify(arr));
  }

  _loadLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_BOARD_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.sort((a, b) => b.score - a.score).slice(0, MAX_ENTRIES);
    } catch {
      return [];
    }
  }

  _saveLocal() {
    localStorage.setItem(STORAGE_BOARD_KEY, JSON.stringify(this.entries));
  }

  getEntries() {
    return [...this.entries];
  }

  getPlayerName() {
    return this.playerName;
  }

  setPlayerName(name) {
    const cleaned = this.sanitizeName(name);
    this.playerName = cleaned;
    localStorage.setItem(STORAGE_NAME_KEY, cleaned);
    return cleaned;
  }

  sanitizeName(name) {
    const trimmed = String(name || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9 _-]/g, '')
      .slice(0, 12);
    return trimmed || 'RUNNER';
  }

  /* ---------- Endless Leaderboard ---------- */

  async fetchGlobal() {
    if (!this.onlineConfigured) {
      return { ok: false, offline: true, entries: this.getEntries() };
    }

    try {
      const endpoint = `${this.apiUrl}/rest/v1/scores?select=${PUBLIC_COLUMNS}&order=score.desc,created_at.asc&limit=${MAX_ENTRIES}`;
      const res = await fetch(endpoint, { method: 'GET', headers: this._headers() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const rows = await res.json();
      if (Array.isArray(rows)) {
        this.entries = rows.map((r) => ({
          id: String(r.id),
          name: r.name,
          score: Number(r.score) || 0,
          distance: Number(r.distance) || 0,
          sector: Number(r.sector) || 1,
          isPlayer: this.myRunIds.has(String(r.id)),
        }));
        this.isOnlineSynced = true;
        this._saveLocal();
      }
      return { ok: true, offline: false, entries: this.getEntries() };
    } catch (err) {
      this.isOnlineSynced = false;
      return { ok: false, offline: true, error: err.message, entries: this.getEntries() };
    }
  }

  async autoSaveEndlessRun({ name, score, distance, sector }) {
    const cleanScore = Math.floor(score);
    if (cleanScore <= 0) {
      return { saved: false, online: false, improved: false, rank: null };
    }

    const cleanName = this.setPlayerName(name);
    const payload = {
      name: cleanName,
      score: Math.max(1, Math.min(500000, cleanScore)),
      distance: Math.max(0, Math.min(100000, Math.floor(distance))),
      sector: Math.max(1, Math.min(4, Math.floor(sector))),
    };

    if (this.onlineConfigured) {
      try {
        const res = await fetch(`${this.apiUrl}/rest/v1/rpc/submit_score`, {
          method: 'POST',
          headers: this._headers(),
          body: JSON.stringify({
            p_name: payload.name,
            p_score: payload.score,
            p_distance: payload.distance,
            p_sector: payload.sector,
            p_token: '',
          }),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const rows = await res.json();
        const savedRow = Array.isArray(rows) ? rows[0] : rows;
        const savedId = savedRow?.id ? String(savedRow.id) : null;
        const improved = Boolean(savedRow?.improved);

        if (savedId && improved) {
          this.myRunIds.add(savedId);
          this._saveMyRunIds();
        }

        await this.fetchGlobal();
        return {
          saved: true,
          online: true,
          improved,
          rank: savedRow?.rank ? Number(savedRow.rank) : null,
        };
      } catch {
        // Fallback to local if offline
      }
    }

    const existingIdx = this.entries.findIndex((e) => e.name === payload.name);
    let improved = false;
    if (existingIdx >= 0) {
      if (payload.score > this.entries[existingIdx].score) {
        Object.assign(this.entries[existingIdx], payload, { isPlayer: true });
        this.myRunIds.add(this.entries[existingIdx].id);
        this._saveMyRunIds();
        improved = true;
      }
    } else {
      const id = `run-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      this.entries.push({ id, ...payload, isPlayer: true });
      this.myRunIds.add(id);
      this._saveMyRunIds();
      improved = true;
    }

    this.entries.sort((a, b) => b.score - a.score);
    this.entries = this.entries.slice(0, MAX_ENTRIES);
    this._saveLocal();

    const idx = this.entries.findIndex((e) => e.name === payload.name);
    return { saved: true, online: false, improved, rank: idx >= 0 ? idx + 1 : null };
  }

  /* ---------- Daily One-Attempt Tracking & Placement ---------- */

  _dailyLockKey(dayKey = getTodayKey()) {
    return `neon_dash_daily_played_${dayKey}`;
  }

  getTodayDailyResult() {
    try {
      const raw = localStorage.getItem(this._dailyLockKey());
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  hasPlayedDailyToday() {
    return Boolean(this.getTodayDailyResult());
  }

  markDailyStarted(modifierName) {
    // Lock today's attempt as soon as the run starts so refreshing cannot replay
    const dayKey = getTodayKey();
    const record = {
      dayKey,
      modifierName,
      score: 0,
      rank: null,
      total: null,
      finished: false,
    };
    localStorage.setItem(this._dailyLockKey(dayKey), JSON.stringify(record));
  }

  /**
   * Submits today's single Daily attempt and returns the player's placement:
   * { rank, total, ahead, online }
   */
  async submitDailyResult({ name, score, distance, sector, modifierName }) {
    const dayKey = getTodayKey();
    const cleanName = this.setPlayerName(name);
    const cleanScore = Math.max(0, Math.min(500000, Math.floor(score)));

    let rank = 1;
    let total = 1;
    let online = false;

    if (this.onlineConfigured && cleanScore > 0) {
      try {
        const res = await fetch(`${this.apiUrl}/rest/v1/rpc/submit_daily_score`, {
          method: 'POST',
          headers: this._headers(),
          body: JSON.stringify({
            p_day: dayKey,
            p_name: cleanName,
            p_score: cleanScore,
            p_distance: Math.max(0, Math.min(100000, Math.floor(distance))),
            p_sector: Math.max(1, Math.min(4, Math.floor(sector))),
          }),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const rows = await res.json();
        const row = Array.isArray(rows) ? rows[0] : rows;
        if (row && row.rank) {
          rank = Number(row.rank);
          total = Number(row.total_players || row.rank);
          online = true;
        }
      } catch {
        // Fallback locally until daily_scores table is created on Supabase
      }
    }

    if (!online) {
      // Compare locally against Endless scores as a preview baseline, or 1/1 if empty
      const localListKey = `neon_dash_daily_local_runs_${dayKey}`;
      let runs = [];
      try {
        const raw = localStorage.getItem(localListKey);
        runs = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(runs)) runs = [];
      } catch {
        runs = [];
      }
      runs.push({ name: cleanName, score: cleanScore });
      localStorage.setItem(localListKey, JSON.stringify(runs));
      const aheadCount = runs.filter((r) => r.score > cleanScore).length;
      rank = aheadCount + 1;
      total = runs.length;
    }

    const result = {
      dayKey,
      modifierName,
      score: cleanScore,
      rank,
      total,
      ahead: Math.max(0, rank - 1),
      online,
      finished: true,
    };

    localStorage.setItem(this._dailyLockKey(dayKey), JSON.stringify(result));
    return result;
  }
}
