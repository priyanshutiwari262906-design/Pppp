/** Procedural Web Audio synthesizer with directional stereo panning and zero external asset dependencies. */

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  setMuted(m: boolean) {
    this.muted = m;
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 0.6;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  private makePan(pan = 0): AudioNode | null {
    if (!this.ctx) return null;
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(this.ctx.destination);
      return p;
    }
    return this.ctx.destination;
  }

  playShot(kind: 'ar' | 'smg' | 'shotgun' | 'sniper' | 'pistol' | 'melee', volume = 0.22, pan = 0) {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const dest = this.makePan(pan);
    if (!dest) return;

    if (kind === 'melee') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.14);
      g.gain.setValueAtTime(volume * 0.8, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g).connect(dest);
      osc.start(now);
      osc.stop(now + 0.16);
      return;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = kind === 'shotgun' || kind === 'sniper' ? 'lowpass' : 'bandpass';
    const baseFreq = kind === 'sniper' ? 950 : kind === 'shotgun' ? 680 : kind === 'smg' ? 1750 : 1250;
    filter.frequency.setValueAtTime(baseFreq * (0.92 + Math.random() * 0.16), now);
    filter.Q.value = kind === 'smg' ? 1.8 : 0.9;

    const g = this.ctx.createGain();
    const dur = kind === 'sniper' ? 0.24 : kind === 'shotgun' ? 0.19 : kind === 'smg' ? 0.065 : 0.095;
    g.gain.setValueAtTime(volume * (kind === 'sniper' ? 1.25 : 1), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter).connect(g).connect(dest);
    noise.start(now);
    noise.stop(now + dur);

    // Punchy low thump
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(kind === 'sniper' ? 140 : kind === 'shotgun' ? 120 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.075);
    og.gain.setValueAtTime(volume * 0.65, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(og).connect(dest);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playHitMarker(headshot: boolean, kill: boolean) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = headshot ? 'triangle' : 'square';
    osc.frequency.setValueAtTime(headshot ? 1480 : 880, now);
    if (kill) {
      osc.frequency.exponentialRampToValueAtTime(1920, now + 0.09);
    }
    g.gain.setValueAtTime(headshot ? 0.16 : 0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (kill ? 0.15 : 0.07));
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + (kill ? 0.16 : 0.08));
  }

  playGlooDeploy() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Crisp crystalline freeze-snap
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(940, now + 0.11);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.24);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 2.4;
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(filter).connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playGlooBlock(pan = 0) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const dest = this.makePan(pan);
    if (!dest) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180 + Math.random() * 240, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.06);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g).connect(dest);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playGlooShatter() {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2100;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    noise.connect(filter).connect(g).connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 0.3);
  }

  playPickup() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.09);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playFootstep(pan = 0, volume = 0.05) {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const dest = this.makePan(pan);
    if (!dest) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340 + Math.random() * 140;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    noise.connect(filter).connect(g).connect(dest);
    noise.start(now);
    noise.stop(now + 0.06);
  }

  playSkill(kind: 'shield' | 'speed' | 'radar') {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    if (kind === 'radar') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(1320, now + 0.25);
    } else if (kind === 'speed') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.22);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.3);
    }
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  playExplosion(pan = 0, volume = 0.34) {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const dest = this.makePan(pan);
    if (!dest) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(580, now);
    filter.frequency.exponentialRampToValueAtTime(90, now + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    noise.connect(filter).connect(g).connect(dest);
    noise.start(now);
    noise.stop(now + 0.56);
  }

  playHeal() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523, 659, 784].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.001, now + i * 0.08);
      g.gain.linearRampToValueAtTime(0.11, now + i * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.2);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.22);
    });
  }

  playVictory(win: boolean) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = win ? [523, 659, 784, 1046] : [330, 294, 247, 196];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = win ? 'triangle' : 'sawtooth';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.001, now + i * 0.12);
      g.gain.linearRampToValueAtTime(win ? 0.14 : 0.08, now + i * 0.12 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.45);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.46);
    });
  }
}
