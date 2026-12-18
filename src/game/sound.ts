import type { TrackId } from './types';

// Musical note frequencies helper
const NOTE_MAP: Record<string, number> = {
  C2: 65.41, Cs2: 69.3, D2: 73.42, Ds2: 77.78, E2: 82.41, F2: 87.31, Fs2: 92.5, G2: 98.0, Gs2: 103.83, A2: 110.0, As2: 116.54, B2: 123.47,
  C3: 130.81, Cs3: 138.59, D3: 146.83, Ds3: 155.56, E3: 164.81, F3: 174.61, Fs3: 185.0, G3: 196.0, Gs3: 207.65, A3: 220.0, As3: 233.08, B3: 246.94,
  C4: 261.63, Cs4: 277.18, D4: 293.66, Ds4: 311.13, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.0, Gs4: 415.3, A4: 440.0, As4: 466.16, B4: 493.88,
  C5: 523.25, Cs5: 554.37, D5: 587.33, Ds5: 622.25, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, Gs5: 830.61, A5: 880.0, As5: 932.33, B5: 987.77,
};

function nf(n: string | null): number {
  if (!n) return 0;
  return NOTE_MAP[n] ?? 0;
}

export class RetroAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private trackId: TrackId = 'khrushchevka';
  private muted = false;
  private playing = false;
  private chased = false;
  private paused = false;

  private step = 0;
  private timer: number | null = null;
  private sirenCooldown = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.6;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.42;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.72;
      this.sfxGain.connect(this.masterGain);

      // Prebuild short white noise buffer for snare, hi-hat, gravel, rustle
      const len = this.ctx.sampleRate * 0.5;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public startMusic(): void {
    this.unlock();
    if (this.playing) return;
    this.playing = true;
    this.step = 0;
    this.scheduleLoop();
  }

  public stopMusic(): void {
    this.playing = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  public setTrack(id: TrackId): void {
    this.trackId = id;
    this.step = 0;
    if (this.playing) {
      this.scheduleLoop();
    }
  }

  public getTrack(): TrackId {
    return this.trackId;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.6, this.ctx.currentTime, 0.03);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setChased(chased: boolean): void {
    this.chased = chased;
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(p ? 0.14 : 0.42, this.ctx.currentTime, 0.05);
    }
  }

  private scheduleLoop(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    const bpm = this.trackId === 'rave' ? 132 : this.trackId === 'chanson' ? 108 : 116;
    const stepMs = (60 / bpm / 2) * 1000; // 8th notes
    this.timer = window.setInterval(() => {
      if (!this.playing || !this.ctx || this.ctx.state !== 'running') return;
      this.tickStep(this.step);
      this.step = (this.step + 1) % 64;
    }, stepMs);
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    dur: number,
    vol: number,
    dest: AudioNode,
    detune = 0,
    slideTo?: number,
    attack = 0.008,
    filterCutoff?: number
  ): void {
    if (!this.ctx || freq <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    }
    if (detune) osc.detune.value = detune;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    if (filterCutoff) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterCutoff, now);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private playNoise(dur: number, vol: number, freq: number, q: number, dest: AudioNode, hp = false): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = hp ? 'highpass' : 'bandpass';
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  private playKick(vol: number, punchy = false): void {
    if (!this.ctx || !this.musicGain) return;
    this.playTone(punchy ? 155 : 120, 'sine', punchy ? 0.16 : 0.22, vol, this.musicGain, 0, 38, 0.004);
  }

  private playSnare(vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    this.playNoise(0.11, vol * 0.9, 1900, 0.9, this.musicGain, false);
    this.playTone(190, 'triangle', 0.07, vol * 0.45, this.musicGain, 0, 95, 0.003);
  }

  private playHat(vol: number, open = false): void {
    if (!this.ctx || !this.musicGain) return;
    this.playNoise(open ? 0.1 : 0.04, vol, 7200, 0.8, this.musicGain, true);
  }

  private tickStep(s: number): void {
    if (!this.musicGain) return;
    const bar = Math.floor(s / 8); // 0..7
    const b = s % 8; // 0..7 (8th notes per bar)

    if (this.sirenCooldown > 0) this.sirenCooldown--;

    // Subtle police siren pulse in chase mode
    if (this.chased && !this.paused && this.sirenCooldown === 0 && s % 16 === 0) {
      this.playSirenPulse();
      this.sirenCooldown = 14;
    }

    if (this.trackId === 'khrushchevka') {
      // Iconic 90s post-punk Russian courtyard vibe (Am - F - C - G)
      const roots = ['A2', 'A2', 'F2', 'F2', 'C3', 'C3', 'G2', 'G2'];
      const root = roots[bar];
      // Driving 8th-note picked bass
      this.playTone(nf(root), 'sawtooth', 0.18, b === 0 ? 0.24 : 0.16, this.musicGain, 0, undefined, 0.005, 520);
      // Punchy acoustic-ish post-punk beat
      if (b === 0 || b === 4) this.playKick(0.36);
      if (b === 2 || b === 6) this.playSnare(0.24);
      if (b % 2 === 1 || this.chased) this.playHat(this.chased ? 0.11 : 0.07);

      // Melancholic cold guitar arpeggio
      const arpTable: string[][] = [
        ['A3', 'E4', 'A4', 'C5', 'E4', 'C5', 'B4', 'E4'],
        ['A3', 'E4', 'C5', 'A4', 'E4', 'B4', 'A4', 'G4'],
        ['F3', 'C4', 'F4', 'A4', 'C4', 'A4', 'G4', 'C4'],
        ['F3', 'C4', 'A4', 'F4', 'C4', 'G4', 'F4', 'E4'],
        ['C4', 'G4', 'C5', 'E5', 'G4', 'E5', 'D5', 'G4'],
        ['C4', 'G4', 'E5', 'C5', 'G4', 'D5', 'C5', 'B4'],
        ['G3', 'D4', 'G4', 'B4', 'D4', 'B4', 'A4', 'D4'],
        ['G3', 'D4', 'B4', 'G4', 'F4', 'E4', 'D4', 'E4'],
      ];
      const arpNote = arpTable[bar][b];
      if (arpNote && b % 1 === 0) {
        this.playTone(nf(arpNote), 'triangle', 0.22, 0.11, this.musicGain, 6, undefined, 0.01, 1800);
      }

      // Wistful Kino-style melody phrase
      const melody: (string | null)[] = [
        null, null, 'E5', 'E5', 'D5', null, 'C5', 'B4',
        'A4', null, null, null, null, 'A4', 'B4', 'C5',
        'C5', null, 'A4', null, 'F4', null, 'G4', 'A4',
        'G4', null, null, null, null, null, 'E4', 'G4',
        'G4', null, 'C5', 'C5', 'D5', null, 'E5', 'D5',
        'C5', null, null, null, null, 'C5', 'B4', 'A4',
        'B4', null, 'D5', null, 'B4', null, 'G4', 'A4',
        'B4', null, 'A4', 'G4', 'E4', null, null, null,
      ];
      const mn = melody[s];
      if (mn) {
        this.playTone(nf(mn), 'square', 0.34, 0.075, this.musicGain, -5, undefined, 0.012, 1300);
        this.playTone(nf(mn), 'sawtooth', 0.34, 0.055, this.musicGain, 7, undefined, 0.015, 1100);
      }
    } else if (this.trackId === 'rave') {
      // Classic 90s Eurodance / Rave u Garazhey (Em - C - D - Bm)
      const roots = ['E2', 'E2', 'C2', 'C2', 'D2', 'D2', 'B2', 'B2'];
      const root = nf(roots[bar]);
      // 4-on-the-floor kick
      if (b % 2 === 0) this.playKick(0.46, true);
      if (b === 2 || b === 6) this.playSnare(0.28);
      if (b % 2 === 1) this.playHat(0.14, b === 3 || b === 7);
      else if (this.chased) this.playHat(0.08);

      // Off-beat bouncy octave Eurodance bass
      if (b % 2 === 1) {
        this.playTone(root * 2, 'sawtooth', 0.16, 0.24, this.musicGain, 0, undefined, 0.005, 850);
      } else {
        this.playTone(root, 'square', 0.14, 0.14, this.musicGain, 0, undefined, 0.005, 420);
      }

      // Catchy Ruki Vverh-ish lead hook
      const hook: (string | null)[] = [
        'B4', null, 'B4', 'A4', 'G4', null, 'E4', 'G4',
        'A4', 'B4', null, 'G4', 'E4', null, 'D4', 'E4',
        'C5', null, 'C5', 'B4', 'A4', null, 'G4', 'A4',
        'G4', 'E4', null, 'C4', 'E4', 'G4', 'A4', null,
        'D5', null, 'D5', 'C5', 'B4', null, 'A4', 'B4',
        'A4', 'F4', null, 'D4', 'F4', 'A4', 'D5', null,
        'B4', null, 'Fs4', 'B4', 'D5', null, 'B4', 'A4',
        'G4', 'A4', 'B4', null, 'E4', null, null, null,
      ];
      const hn = hook[s];
      if (hn) {
        this.playTone(nf(hn), 'sawtooth', 0.18, 0.11, this.musicGain, 10, undefined, 0.006, 2600);
        this.playTone(nf(hn) * 1.004, 'square', 0.16, 0.06, this.musicGain, -8, undefined, 0.006, 2200);
      }
      // Subtle chord stabs on off-beats
      if (b === 1 || b === 5) {
        const chords: string[][] = [
          ['E4', 'G4', 'B4'], ['E4', 'G4', 'B4'],
          ['C4', 'E4', 'G4'], ['C4', 'E4', 'G4'],
          ['D4', 'Fs4', 'A4'], ['D4', 'Fs4', 'A4'],
          ['B3', 'D4', 'Fs4'], ['B3', 'D4', 'Fs4'],
        ];
        chords[bar].forEach((cn) => {
          this.playTone(nf(cn), 'triangle', 0.08, 0.05, this.musicGain!, 0, undefined, 0.004, 1500);
        });
      }
    } else {
      // Warm 90s courtyard chanson / blatnaya guitar (Cm - Cm - Fm - Fm - G - G - Cm - G)
      const roots = ['C3', 'C3', 'F2', 'F2', 'G2', 'G2', 'C3', 'G2'];
      const fifths = ['G2', 'G2', 'C3', 'C3', 'D3', 'D3', 'G2', 'D3'];
      const chords: string[][] = [
        ['C4', 'Ds4', 'G4'], ['C4', 'Ds4', 'G4'],
        ['F3', 'Gs3', 'C4'], ['F3', 'Gs3', 'C4'],
        ['G3', 'B3', 'D4'], ['G3', 'B3', 'D4'],
        ['C4', 'Ds4', 'G4'], ['G3', 'B3', 'D4'],
      ];
      // Classic Russian boom-chak bass + strum
      if (b === 0) {
        this.playTone(nf(roots[bar]), 'triangle', 0.28, 0.3, this.musicGain, 0, undefined, 0.005, 650);
        this.playKick(0.24);
      }
      if (b === 4) {
        this.playTone(nf(fifths[bar]), 'triangle', 0.26, 0.26, this.musicGain, 0, undefined, 0.005, 650);
        this.playKick(0.18);
      }
      if (b === 2 || b === 6) {
        chords[bar].forEach((n, idx) => {
          this.playTone(nf(n), 'sawtooth', 0.14, 0.052, this.musicGain!, idx * 3 - 3, undefined, 0.008, 1200);
        });
        this.playSnare(0.14);
      }
      if (this.chased && b % 2 === 1) this.playHat(0.08);

      // Soulful trumpet/accordion-ish melody
      const mel: (string | null)[] = [
        'G4', 'G4', 'Gs4', 'G4', 'F4', 'Ds4', 'C4', null,
        null, 'C4', 'D4', 'Ds4', 'G4', null, null, null,
        'Gs4', 'Gs4', 'A4', 'Gs4', 'G4', 'F4', 'D4', null,
        null, 'D4', 'Ds4', 'F4', 'Gs4', 'G4', 'F4', null,
        'G4', null, 'B4', 'D5', 'C5', 'B4', 'A4', 'G4',
        'F4', null, 'G4', 'F4', 'Ds4', 'D4', 'C4', 'B3',
        'C4', null, 'Ds4', 'G4', 'C5', null, 'G4', 'Ds4',
        'D4', null, 'F4', 'G4', 'B4', 'G4', null, null,
      ];
      const mn = mel[s];
      if (mn) {
        this.playTone(nf(mn), 'triangle', 0.26, 0.14, this.musicGain, 4, undefined, 0.015, 1600);
      }
    }
  }

  public playSirenPulse(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.linearRampToValueAtTime(880, now + 0.18);
    osc.frequency.linearRampToValueAtTime(620, now + 0.36);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.44);
  }

  public playFootstep(sprint = false): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playNoise(0.035, sprint ? 0.09 : 0.05, sprint ? 900 : 650, 1.5, this.sfxGain, false);
  }

  public playDropRustle(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playNoise(0.08, 0.16, 2600, 1.2, this.sfxGain, true);
  }

  public playCash(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playTone(880, 'square', 0.07, 0.16, this.sfxGain, 0, undefined, 0.003, 2800);
    setTimeout(() => {
      if (this.sfxGain) this.playTone(1318.5, 'square', 0.18, 0.18, this.sfxGain, 0, undefined, 0.003, 3000);
    }, 65);
  }

  public playBottle(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playTone(1560, 'sine', 0.08, 0.14, this.sfxGain);
    setTimeout(() => {
      if (this.sfxGain) this.playTone(2090, 'sine', 0.12, 0.12, this.sfxGain);
    }, 50);
  }

  public playPowderPickup(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playTone(520, 'triangle', 0.09, 0.18, this.sfxGain, 0, 740);
  }

  public playSemechki(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playNoise(0.045, 0.2, 3200, 2, this.sfxGain, true);
    setTimeout(() => {
      if (this.sfxGain) this.playNoise(0.05, 0.2, 2800, 2, this.sfxGain, true);
    }, 80);
  }

  public playWhistle(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2200, now);
    osc.frequency.linearRampToValueAtTime(2650, now + 0.07);
    osc.frequency.linearRampToValueAtTime(2400, now + 0.18);
    osc.frequency.linearRampToValueAtTime(2750, now + 0.28);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playCaught(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playTone(220, 'sawtooth', 0.28, 0.26, this.sfxGain, 0, 78, 0.005, 600);
    setTimeout(() => {
      if (this.sfxGain) this.playTone(140, 'sawtooth', 0.35, 0.28, this.sfxGain, 0, 55, 0.005, 450);
    }, 130);
  }

  public playEscape(): void {
    if (!this.ctx || !this.sfxGain) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      setTimeout(() => {
        if (this.sfxGain) this.playTone(f, 'triangle', 0.16, 0.18, this.sfxGain);
      }, i * 75);
    });
  }

  public playQuestComplete(): void {
    if (!this.ctx || !this.sfxGain) return;
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      setTimeout(() => {
        if (this.sfxGain) this.playTone(f, 'square', 0.18, 0.14, this.sfxGain, 0, undefined, 0.004, 2400);
      }, i * 85);
    });
  }

  public playSquat(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playTone(180, 'sine', 0.09, 0.15, this.sfxGain, 0, 110);
  }

  public playCarStart(): void {
    if (!this.ctx || !this.sfxGain) return;
    // Sputtering rusty Lada 2106 ignition!
    for (let i = 0; i < 6; i++) {
      setTimeout(() => {
        if (this.sfxGain) this.playTone(75 + i * 8, 'sawtooth', 0.09, 0.22, this.sfxGain, 0, 58, 0.004, 380);
      }, i * 110);
    }
    setTimeout(() => {
      if (this.sfxGain) {
        this.playTone(110, 'sawtooth', 0.85, 0.24, this.sfxGain, 0, 195, 0.04, 580);
        this.playTone(55, 'square', 0.85, 0.18, this.sfxGain, 0, 98, 0.04, 320);
      }
    }, 680);
  }

  public playBuy(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playTone(659.25, 'triangle', 0.08, 0.2, this.sfxGain);
    setTimeout(() => {
      if (this.sfxGain) this.playTone(987.77, 'triangle', 0.14, 0.2, this.sfxGain);
    }, 70);
  }

  public playError(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playTone(170, 'square', 0.12, 0.16, this.sfxGain, 0, 130, 0.004, 600);
  }

  public playBatSwing(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playNoise(0.11, 0.22, 1200, 1.1, this.sfxGain, false);
    this.playTone(260, 'triangle', 0.1, 0.12, this.sfxGain, 0, 95, 0.005);
  }

  public playBatBonk(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playTone(240, 'triangle', 0.14, 0.36, this.sfxGain, 0, 72, 0.002);
    this.playNoise(0.08, 0.28, 900, 1.2, this.sfxGain, false);
    setTimeout(() => {
      if (this.sfxGain) this.playTone(760, 'sine', 0.16, 0.12, this.sfxGain, 0, 520);
    }, 65);
  }

  public playDoor(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playTone(145, 'sawtooth', 0.14, 0.16, this.sfxGain, 0, 92, 0.008, 420);
    this.playNoise(0.09, 0.14, 520, 1.5, this.sfxGain, false);
  }

  public playMailbox(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playTone(980, 'square', 0.06, 0.14, this.sfxGain, 0, 1280, 0.003, 2400);
    setTimeout(() => {
      if (this.sfxGain) this.playTone(1320, 'triangle', 0.12, 0.16, this.sfxGain);
    }, 55);
  }

  public playLevelDrive(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playCarStart();
    setTimeout(() => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        setTimeout(() => {
          if (this.sfxGain) this.playTone(f, 'square', 0.16, 0.1, this.sfxGain, 0, undefined, 0.005, 2200);
        }, i * 100);
      });
    }, 450);
  }
}
