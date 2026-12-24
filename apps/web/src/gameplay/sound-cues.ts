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
/** Plays only decoded Sound material. Unlocking never queues or replays a cue. */
export class CueAudio {
  private context: AudioContext | null = null;
  private buffer: AudioBuffer | null = null;
  private enabled = false;
  private loading = false;
  private readonly active = new Set<AudioBufferSourceNode>();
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
  cancel(): void {
    for (const source of this.active) source.stop();
    this.active.clear();
  }
}
