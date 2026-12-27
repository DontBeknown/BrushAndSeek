import type { HorrorTiming } from './horror-timing';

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
    | { source: AudioBufferSourceNode; gain: GainNode; level: number }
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
    this.previous = { ...clock, elapsed: Math.max(previous, clock.elapsed) };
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
      const source = context.createBufferSource(),
        gain = context.createGain();
      source.buffer = this.noise;
      source.loop = true;
      gain.gain.value = 0;
      gain.connect(context.destination);
      const air = context.createBiquadFilter();
      air.type = 'lowpass';
      air.frequency.value = 240;
      const bed = context.createGain();
      bed.gain.value = 0.14;
      source.connect(air).connect(bed).connect(gain);
      source.start();
      this.atmosphere = { source, gain, level: 0 };
    }
    const { source, gain } = this.atmosphere;
    const level = clock.duck ? 0 : volume;
    if (level !== this.atmosphere.level) {
      gain.gain.setTargetAtTime(level, now, 0.04);
      this.atmosphere.level = level;
    }
    if (clock.duck) return;
    // Only cross live beats. A snapshot or a sleeping tab skips missed sounds.
    const crossed = (at: number) =>
      previous < at && clock.elapsed >= at && clock.elapsed - at < 500;
    const creak = crossed(clock.duration / 4);
    const inhale = crossed(clock.duration / 2 + 4750);
    const rasp = crossed(clock.duration / 2 + 7750);
    if (!creak && !inhale && !rasp) return;
    const filter = context.createBiquadFilter(),
      envelope = context.createGain();
    filter.type = 'bandpass';
    filter.Q.value = creak ? 35 : rasp ? 4 : 1.2;
    filter.frequency.setValueAtTime(creak ? 340 : rasp ? 800 : 380, now);
    filter.frequency.exponentialRampToValueAtTime(
      creak ? 530 : rasp ? 260 : 1150,
      now + 0.8,
    );
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(
      creak ? 1.6 : 0.38,
      now + (creak ? 0.12 : 0.85),
    );
    envelope.gain.linearRampToValueAtTime(0, now + (creak ? 0.9 : 1.7));
    source.connect(filter).connect(envelope).connect(gain);
  }
  private stopHorror(): void {
    this.atmosphere?.source.stop();
    this.atmosphere?.source.disconnect();
    this.atmosphere = undefined;
    this.previous = null;
  }
  cancel(): void {
    this.stopHorror();
    for (const source of this.active) source.stop();
    this.active.clear();
  }
}
