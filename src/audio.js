/**
 * Procedural Web Audio API sound synthesizer + chill synthwave background music.
 * Zero external audio assets required.
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('neon_dash_muted') === '1';
    this.musicEnabled = localStorage.getItem('neon_dash_music') !== '0';

    // Chill synthwave sequencer state
    this.musicMaster = null;
    this.musicInterval = null;
    this.musicPlaying = false;
    this.musicDucked = false;
    this.stepIndex = 0;

    // Warm A-minor / F-major / C-major / G-major chill progression (Hz)
    this.chordProgression = [
      { bass: 55.0, pad: [220.0, 261.63, 329.63], arp: [329.63, 392.0, 440.0, 523.25] }, // Am7
      { bass: 43.65, pad: [174.61, 220.0, 261.63], arp: [261.63, 329.63, 349.23, 440.0] }, // Fmaj7
      { bass: 65.41, pad: [196.0, 261.63, 329.63], arp: [329.63, 392.0, 523.25, 392.0] }, // C
      { bass: 49.0, pad: [196.0, 246.94, 293.66], arp: [293.66, 392.0, 493.88, 392.0] }, // G
    ];
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.musicMaster = this.ctx.createGain();
      this.musicMaster.gain.value = this._targetMusicVolume();
      this.musicMaster.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _targetMusicVolume() {
    if (this.muted || !this.musicEnabled) return 0;
    return this.musicDucked ? 0.14 : 0.34;
  }

  _syncMusicGain(rampSeconds = 0.25) {
    if (!this.ctx || !this.musicMaster) return;
    const now = this.ctx.currentTime;
    const target = this._targetMusicVolume();
    this.musicMaster.gain.cancelScheduledValues(now);
    this.musicMaster.gain.setValueAtTime(this.musicMaster.gain.value, now);
    this.musicMaster.gain.linearRampToValueAtTime(target, now + rampSeconds);
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('neon_dash_muted', this.muted ? '1' : '0');
    this._syncMusicGain(0.15);
    return this.muted;
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    localStorage.setItem('neon_dash_music', this.musicEnabled ? '1' : '0');
    if (this.musicEnabled) {
      this.startMusic();
    }
    this._syncMusicGain(0.2);
    return this.musicEnabled;
  }

  setMusicDuck(ducked) {
    this.musicDucked = ducked;
    this._syncMusicGain(0.3);
  }

  startMusic() {
    if (!this.musicEnabled && !this.musicPlaying) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    this._syncMusicGain(0.4);
    if (this.musicPlaying) return;

    this.musicPlaying = true;
    // Relaxed 96 BPM eighth-note grid (312.5 ms per step)
    const stepMs = 312.5;
    this._playMusicStep();
    this.musicInterval = window.setInterval(() => {
      if (!this.musicPlaying || !this.ctx || this.ctx.state !== 'running') return;
      if (this.muted || !this.musicEnabled) return;
      this._playMusicStep();
    }, stepMs);
  }

  stopMusic() {
    this.musicPlaying = false;
    if (this.musicInterval !== null) {
      clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
  }

  _playMusicStep() {
    const ctx = this.ctx;
    if (!ctx || !this.musicMaster) return;

    const now = ctx.currentTime + 0.02;
    const barStep = this.stepIndex % 16; // 16 eighth-notes = 2 bars per chord
    const chordIdx = Math.floor(this.stepIndex / 16) % this.chordProgression.length;
    const chord = this.chordProgression[chordIdx];

    // 1. Warm lowpass synth pad on beat 1 of each chord
    if (barStep === 0) {
      chord.pad.forEach((freq) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime((Math.random() - 0.5) * 8, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(620, now);
        filter.Q.value = 0.7;

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.055, now + 0.65);
        gain.gain.setValueAtTime(0.05, now + 3.9);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 4.95);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.musicMaster);
        osc.start(now);
        osc.stop(now + 5.0);
      });
    }

    // 2. Soft rolling sub-bass pulse on quarter notes
    if (barStep % 2 === 0) {
      const bassOsc = ctx.createOscillator();
      const bassFilter = ctx.createBiquadFilter();
      const bassGain = ctx.createGain();

      bassOsc.type = 'triangle';
      const octaveBump = barStep === 6 || barStep === 14 ? 2 : 1;
      bassOsc.frequency.setValueAtTime(chord.bass * octaveBump, now);

      bassFilter.type = 'lowpass';
      bassFilter.frequency.setValueAtTime(280, now);

      bassGain.gain.setValueAtTime(0.001, now);
      bassGain.gain.linearRampToValueAtTime(0.18, now + 0.03);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);

      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(this.musicMaster);
      bassOsc.start(now);
      bassOsc.stop(now + 0.55);
    }

    // 3. Chill dreamy arpeggio pluck (gentle sparse pattern)
    const arpPattern = [0, -1, 1, 2, -1, 3, 2, -1, 0, -1, 2, 1, -1, 3, 1, -1];
    const arpNoteIdx = arpPattern[barStep];
    if (arpNoteIdx >= 0) {
      const freq = chord.arp[arpNoteIdx];
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicMaster);
      osc.start(now);
      osc.stop(now + 0.45);
    }

    // 4. Subtle soft lo-fi kick on beats 1 and 3
    if (barStep % 4 === 0) {
      const kick = ctx.createOscillator();
      const kGain = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(98, now);
      kick.frequency.exponentialRampToValueAtTime(38, now + 0.12);

      kGain.gain.setValueAtTime(0.16, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      kick.connect(kGain);
      kGain.connect(this.musicMaster);
      kick.start(now);
      kick.stop(now + 0.18);
    }

    // 5. Very soft brushed hi-hat on offbeats
    if (barStep % 2 === 1) {
      const len = Math.floor(ctx.sampleRate * 0.045);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(6200, now);

      const hGain = ctx.createGain();
      hGain.gain.setValueAtTime(0.028, now);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

      noise.connect(hp);
      hp.connect(hGain);
      hGain.connect(this.musicMaster);
      noise.start(now);
    }

    this.stepIndex = (this.stepIndex + 1) % (this.chordProgression.length * 16);
  }

  /* ---------- Sound Effects ---------- */

  playJump() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.11);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playDoubleJump() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [392, 587.33].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.045;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.35, t + 0.09);

      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  playDash() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.18);

    oscGain.gain.setValueAtTime(0.15, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);

    const bufferSize = Math.floor(ctx.sampleRate * 0.18);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.18);
    filter.Q.value = 1.4;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
  }

  playSlam() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playShard(combo = 1) {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const baseFreq = scale[Math.min(combo - 1, scale.length - 1)];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.setValueAtTime(baseFreq * 1.5, now + 0.055);

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playNearMiss() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.08);

    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playSectorUp() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.065;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.19);
    });
  }

  playCrash() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.34);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.37);

    const bufferSize = Math.floor(ctx.sampleRate * 0.28);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.5);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + 0.28);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
  }
}
