import { expect, it } from 'vitest';
import { cuePan } from './sound-cues';
it('12: touch stays left of center while a mouse at 20% hears the same 40% source on the right', () => {
  expect(cuePan(400, 1000, 'touch', 200)).toBeCloseTo(-0.2);
  expect(cuePan(400, 1000, 'mouse', 200)).toBeCloseTo(0.4);
  expect(cuePan(2000, 1000, 'mouse', 0)).toBe(1);
});
