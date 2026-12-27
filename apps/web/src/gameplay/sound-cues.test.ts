import { afterEach, expect, it, vi } from 'vitest';
import { CueAudio, cuePan } from './sound-cues';
it('12: touch stays left of center while a mouse at 20% hears the same 40% source on the right', () => {
  expect(cuePan(400, 1000, 'touch', 200)).toBeCloseTo(-0.2);
  expect(cuePan(400, 1000, 'mouse', 200)).toBeCloseTo(0.4);
  expect(cuePan(2000, 1000, 'mouse', 0)).toBe(1);
});

afterEach(() => vi.unstubAllGlobals());
function setup(fail = false) {
  const stop = vi.fn(),
    start = vi.fn(),
    setTargetAtTime = vi.fn(),
    ramp = vi.fn();
  const node = () => ({
    connect: (next: unknown) => next,
    disconnect: vi.fn(),
    start,
    stop,
    gain: {
      setTargetAtTime,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: ramp,
    },
    pan: { value: 0 },
    frequency: {
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    Q: { value: 0 },
  });
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running';
      currentTime = 1;
      sampleRate = 100;
      async resume() {
        if (fail) throw Error('locked');
      }
      decodeAudioData = () => ({});
      createBuffer = () => ({ getChannelData: () => new Float32Array(400) });
      createBufferSource = node;
      createGain = node;
      createBiquadFilter = node;
      createStereoPanner = node;
    },
  );
  vi.stubGlobal('fetch', async () => ({
    ok: true,
    arrayBuffer: () => new ArrayBuffer(0),
  }));
  const button = Object.assign(new EventTarget(), {
    setAttribute: vi.fn(),
    disabled: false,
  });
  const audio = new CueAudio(button as unknown as HTMLButtonElement);
  async function click() {
    button.dispatchEvent(new Event('click'));
    await vi.waitFor(() => expect(button.disabled).toBe(false));
  }
  return { audio, click, stop, start, setTargetAtTime, ramp };
}
const clock = {
  elapsed: 64749,
  duration: 120000,
  matchId: 'h01',
  duck: false,
  act: 'listening',
};
it('H01: locked or failed unlock stays silent', async () => {
  const { audio, click, start } = setup(true);
  audio.updateHorror(clock, 1);
  await click();
  audio.updateHorror(clock, 1);
  expect(audio.play([0])).toBe(false);
  expect(start).not.toHaveBeenCalled();
});
it('H01: duck without a cue, inhale once, mute separately and skip missed beats', async () => {
  const { audio, click, start, stop, setTargetAtTime, ramp } = setup();
  await click();
  audio.updateHorror({ ...clock, elapsed: 59000 }, 1);
  audio.updateHorror({ ...clock, elapsed: 60000, duck: true }, 1);
  expect(setTargetAtTime).toHaveBeenLastCalledWith(0, 1, 0.04);
  audio.updateHorror(clock, 1);
  const breath = { ...clock, elapsed: 64750 };
  audio.updateHorror(breath, 1);
  audio.updateHorror(breath, 1);
  expect(ramp).toHaveBeenCalledTimes(2);
  audio.updateHorror(breath, 0);
  expect(stop).toHaveBeenCalledOnce();
  expect(audio.play([0.4])).toBe(true);
  expect(start).toHaveBeenCalledTimes(2);
  audio.updateHorror(breath, 1);
  audio.updateHorror(null, 1);
  audio.updateHorror({ ...clock, elapsed: 78000 }, 1);
  expect(ramp).toHaveBeenCalledTimes(2);
  await click();
  expect(stop).toHaveBeenCalledTimes(4);
});
