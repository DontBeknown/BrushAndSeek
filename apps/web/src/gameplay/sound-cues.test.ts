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
    disconnect = vi.fn(),
    start = vi.fn(),
    setTargetAtTime = vi.fn(),
    ramp = vi.fn(),
    pan = vi.fn(),
    frequency = vi.fn();
  const node = () => ({
    connect: (next: unknown) => next,
    disconnect,
    start,
    stop,
    gain: {
      setTargetAtTime,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: ramp,
    },
    pan: { value: 0 },
    frequency: {
      setValueAtTime: frequency,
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
      createStereoPanner = () => {
        pan();
        return node();
      };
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
  return {
    audio,
    click,
    stop,
    start,
    setTargetAtTime,
    ramp,
    pan,
    frequency,
    disconnect,
  };
}
const clock = {
  elapsed: 64749,
  duration: 120000,
  matchId: 'h01',
  duck: false,
  act: 'listening',
  role: 'seeker' as const,
  beat: 90,
  bpm: 110,
  eyes: 0,
  finalBeat: 0,
  nextBeatMs: 50251,
};
it.each([30000, 120000])(
  'H03: %i ms finale skips stale beats and holds silence',
  async (duration) => {
    const { audio, click, frequency, stop, start } = setup();
    await click();
    const step = duration / 120;
    const tick = (finalBeat: number, offset = 0) =>
      audio.updateHorror(
        {
          ...clock,
          duration,
          finalBeat,
          act: finalBeat ? 'final' : 'feeding',
          elapsed: duration - (6 - finalBeat) * step + offset,
          nextBeatMs: step - offset,
        },
        1,
      );
    tick(0, step - 20);
    tick(1);
    expect(stop).toHaveBeenCalledOnce();
    for (let i = 2; i <= 5; i++) {
      tick(i - 1, step - 20);
      tick(i);
      tick(i);
      audio.reaction('miss');
    }
    expect(frequency.mock.calls.map((call) => call[0])).toEqual(
      duration === 30000 ? [120, 280] : [120, 280, 780],
    );
    for (const [, , length] of start.mock.calls.slice(1))
      expect(length).toBeLessThanOrEqual(step / 1000);
    frequency.mockClear();
    audio.updateHorror(null, 1);
    tick(2);
    tick(4);
    tick(3);
    tick(4);
    await click();
    tick(5);
    expect(frequency).not.toHaveBeenCalled();
  },
);
it('H03: a clock jump to the held breath cuts off a running inhale', async () => {
  const { audio, click, disconnect, frequency } = setup();
  await click();
  const final = { ...clock, act: 'final', nextBeatMs: 1000 };
  audio.updateHorror(
    { ...final, finalBeat: 2, elapsed: 116900, nextBeatMs: 100 },
    1,
  );
  audio.updateHorror({ ...final, finalBeat: 3, elapsed: 117000 }, 1);
  expect(frequency).toHaveBeenCalledOnce();
  disconnect.mockClear();
  audio.updateHorror({ ...final, finalBeat: 5, elapsed: 119000 }, 1);
  expect(disconnect).toHaveBeenCalled();
});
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
  expect(start).toHaveBeenCalledTimes(3);
  audio.updateHorror(breath, 1);
  audio.updateHorror(null, 1);
  audio.updateHorror({ ...clock, elapsed: 78000 }, 1);
  expect(ramp).toHaveBeenCalledTimes(2);
  await click();
  expect(stop).toHaveBeenCalledTimes(4);
});

it('H02: beats are centered and depend only on role and time', async () => {
  const { audio, click, frequency, pan } = setup();
  await click();
  const beat = { ...clock, elapsed: 109000, act: 'feeding', beat: 120 };
  for (const role of ['seeker', 'hider'] as const) {
    for (const occupied of [false, true]) {
      const state = {
        ...beat,
        role,
        eyes: occupied ? 2 : 0,
        pointerX: occupied ? 3 : 900,
        occupied,
      };
      audio.updateHorror({ ...state, elapsed: 108800, beat: 119 }, 1);
      audio.updateHorror(state, 1);
      audio.updateHorror(state, 1);
      expect(frequency.mock.calls.map((call) => call[0])).toEqual(
        role === 'seeker' ? [580] : [112, 340],
      );
      frequency.mockClear();
      audio.updateHorror(null, 1);
    }
  }
  audio.updateHorror({ ...beat, duck: true }, 1);
  audio.reaction('switch');
  audio.reaction('miss');
  expect(frequency).not.toHaveBeenCalled();
  expect(pan).not.toHaveBeenCalled();
  expect(audio.play([0.75])).toBe(true);
  expect(pan).toHaveBeenCalledOnce();
});
