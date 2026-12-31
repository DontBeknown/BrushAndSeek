import { searchInhaleAt, type HorrorTiming } from './horror-timing';

export function cuePan(
  sourceScreenX: number,
  screenWidth: number,
  mode: 'mouse' | 'touch',
  cursorX: number,
): number {
  const reference = mode === 'touch' ? screenWidth / 2 : cursorX;
  return Math.max(
    -1,
    Math.min(1, (2 * (sourceScreenX - reference)) / Math.max(1, screenWidth)),
  );
}
/** Plays the bundled cue. Unlocking never queues or replays a cue. */
export class CueAudio {
  private context: AudioContext | null = null;
  private buffer: AudioBuffer | null = null;
  private enabled = false;
  private loading = false;
  private readonly active = new Set<AudioBufferSourceNode>();
  private atmosphere:
    | { source: AudioBufferSourceNode | null; gain: GainNode; level: number }
    | undefined;
  private previous: HorrorTiming = null;
  private noise?: AudioBuffer;
  constructor(private readonly button: HTMLButtonElement) {
    button.addEventListener('click', () => {
      if (this.enabled) {
        this.enabled = false;
        this.cancel();
        this.render();
      } else void this.enable();
    });
    this.render();
  }
  private render(): void {
    this.button.setAttribute(
      'aria-label',
      this.enabled ? 'Mute sound' : 'Enable sound',
    );
    this.button.setAttribute('aria-pressed', String(this.enabled));
    this.button.title = this.enabled ? 'Sound on' : 'Enable sound cues';
  }
  private async enable(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    this.button.disabled = true;
    try {
      this.context ??= new AudioContext();
      await this.context.resume();
      if (!this.buffer) {
        const response = await fetch('/audio/hider-cue.wav');
        if (!response.ok) throw new Error('Sound unavailable');
        this.buffer = await this.context.decodeAudioData(
          await response.arrayBuffer(),
        );
      }
      this.enabled = true;
      this.render();
    } catch {
      this.button.setAttribute('aria-label', 'Sound unavailable');
      this.button.title = 'Sound unavailable';
    } finally {
      this.loading = false;
      this.button.disabled = false;
    }
  }
  play(pans: readonly number[]): boolean {
    const context = this.context,
      buffer = this.buffer;
    if (
      !this.enabled ||
      !context ||
      !buffer ||
      context.state !== 'running' ||
      !pans.length
    )
      return false;
    const at = context.currentTime + 0.02;
    for (const pan of pans) {
      const source = context.createBufferSource(),
        gain = context.createGain(),
        panner = context.createStereoPanner();
      source.buffer = buffer;
      gain.gain.value = 0.5 / pans.length;
      gain.channelCount = 1;
      gain.channelCountMode = 'explicit';
      panner.pan.value = pan;
      source.connect(gain).connect(panner).connect(context.destination);
      this.active.add(source);
      source.onended = () => {
        this.active.delete(source);
        source.disconnect();
        gain.disconnect();
        panner.disconnect();
      };
      source.start(at);
    }
    return true;
  }
  updateHorror(clock: HorrorTiming, volume: number): void {
    const context = this.context;
    if (!clock || !this.enabled || !volume || context?.state !== 'running') {
      this.stopHorror();
      return;
    }
    if (clock.matchId !== this.previous?.matchId) this.stopHorror();
    const previous = this.previous?.elapsed ?? clock.elapsed;
    const beat = this.previous?.beat ?? clock.beat;
    // A server clock correction can end a beat before its audio envelope finishes.
    if (clock.finalBeat !== this.previous?.finalBeat) this.stopHorror();
    this.previous = {
      ...clock,
      elapsed: Math.max(previous, clock.elapsed),
      beat: Math.max(beat, clock.beat),
    };
    if (clock.finalBeat === 1 || clock.finalBeat === 5) return;
    if (clock.duck && !this.atmosphere) return;
    const now = context.currentTime;
    if (!this.atmosphere) {
      if (!this.noise) {
        this.noise = context.createBuffer(
          1,
          context.sampleRate * 4,
          context.sampleRate,
        );
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++)
          samples[i] = Math.random() * 2 - 1;
      }
      const gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(context.destination);
      const source = clock.finalBeat ? null : context.createBufferSource();
      if (source) {
        source.buffer = this.noise;
        source.loop = true;
        const air = context.createBiquadFilter();
        air.type = 'lowpass';
        air.frequency.value = 240;
        const bed = context.createGain();
        bed.gain.value = 0.14;
        source.connect(air).connect(bed).connect(gain);
        source.start();
      }
      this.atmosphere = { source, gain, level: 0 };
    }
    const { gain } = this.atmosphere;
    const level = clock.duck ? 0 : volume;
    if (level !== this.atmosphere.level) {
      gain.gain.setTargetAtTime(level, now, 0.04);
      this.atmosphere.level = level;
    }
    if (clock.duck) return;
    // Only cross live beats. A snapshot or a sleeping tab skips missed sounds.
    const crossed = (at: number) =>
      previous < at && clock.elapsed >= at && clock.elapsed - at < 500;
    if (clock.finalBeat) {
      const remaining = clock.nextBeatMs / 1000;
      const boundary = clock.elapsed + clock.nextBeatMs - clock.duration / 120;
      if (
        !crossed(boundary) ||
        clock.elapsed - previous > 500 ||
        remaining < 0.08
      )
        return;
      if (clock.finalBeat === 2)
        this.sweep(120, 44, 2, 1.3, 0.025, Math.min(0.4, remaining));
      if (clock.finalBeat === 3)
        this.sweep(
          280,
          1500,
          1,
          0.55,
          Math.min(0.3, remaining / 2),
          Math.min(0.9, remaining),
        );
      if (clock.finalBeat === 4 && remaining >= 0.3)
        this.sweep(780, 2100, 5, 0.23, 0.04, 0.28);
      return;
    }
    const creak = crossed(clock.duration / 4);
    const inhale = crossed(searchInhaleAt(clock.duration));
    const rasp = crossed(clock.duration / 2 + 7750);
    if (creak) this.sweep(340, 530, 35, 1.6, 0.12, 0.9);
    if (inhale) this.sweep(380, 1150, 1.2, 0.38, 0.85, 1.7);
    if (rasp) this.sweep(800, 260, 4, 0.38, 0.85, 1.7);
    if (
      clock.act === 'gallery' ||
      clock.beat !== beat + 1 ||
      clock.elapsed - previous > 500
    )
      return;
    const feeding = clock.act === 'feeding';
    if (clock.role === 'hider') {
      this.sweep(112, 52, 2, 0.9, 0.025, 0.19);
      if (clock.act === 'listening') return;
      if (clock.beat % 3 === 0)
        this.sweep(340, feeding ? 1700 : 1050, 1, 0.25, 0.32, 0.87);
      if (clock.beat % 3 === 2) this.sweep(1850, 380, 5, 0.2, 0.035, 0.21);
    } else if (clock.act !== 'listening') {
      if (clock.beat % (feeding ? 2 : 4) === 0)
        this.sweep(580, 1600, 2, 0.28, 0.14, 0.35);
      if (clock.beat % 8 === 3) this.sweep(180, 70, 3, 0.7, 0.48, 1.45);
    }
  }
  reaction(kind: 'miss' | 'switch'): void {
    if (this.previous?.finalBeat) return;
    if (kind === 'miss') {
      this.sweep(2000, 300, 2, 0.5, 0.006, 0.09);
      this.sweep(300, 68, 1, 0.85, 0.012, 0.16);
    } else this.sweep(135, 780, 2, 0.42, 0.06, 0.36);
  }
  // Each centered sound ends independently. Only the bundled cue uses a panner.
  private sweep(
    from: number,
    to: number,
    q: number,
    peak: number,
    attack: number,
    length: number,
  ): void {
    const context = this.context;
    if (!context || !this.noise || !this.atmosphere?.level) return;
    const now = context.currentTime,
      source = context.createBufferSource(),
      filter = context.createBiquadFilter(),
      envelope = context.createGain();
    source.buffer = this.noise;
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(
      to,
      now + Math.min(0.8, length),
    );
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(peak, now + attack);
    envelope.gain.linearRampToValueAtTime(0, now + length);
    source.connect(filter).connect(envelope).connect(this.atmosphere.gain);
    source.start(now, 0, length);
  }
  private stopHorror(): void {
    this.atmosphere?.source?.stop();
    this.atmosphere?.source?.disconnect();
    this.atmosphere?.gain.disconnect();
    this.atmosphere = undefined;
    this.previous = null;
  }
  cancel(): void {
    this.stopHorror();
    for (const source of this.active) source.stop();
    this.active.clear();
  }
}
