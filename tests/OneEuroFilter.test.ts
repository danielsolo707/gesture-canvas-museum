import { describe, expect, it } from 'vitest';
import { OneEuroFilter } from '../src/smoothing/OneEuroFilter';

describe('OneEuroFilter', () => {
  it('uses the first observation as the initial value', () => {
    const filter = new OneEuroFilter();

    expect(filter.filter('Right', 8, 'x', 0.72, 100)).toBe(0.72);
  });

  it('smooths later observations and can reset one hand independently', () => {
    const filter = new OneEuroFilter();
    filter.filter('Right', 8, 'x', 0.2, 100);

    const smoothed = filter.filter('Right', 8, 'x', 0.8, 116.67);
    expect(smoothed).toBeGreaterThan(0.2);
    expect(smoothed).toBeLessThan(0.8);

    filter.reset('Right');
    expect(filter.filter('Right', 8, 'x', 0.8, 200)).toBe(0.8);
  });

  it('seeds every landmark axis from its own observation', () => {
    const filter = new OneEuroFilter();
    const landmarks = new Float32Array([0.25, 0.5, -0.1, 0.75, 0.4, -0.2]);

    expect(filter.filterLandmarks('Left', landmarks, 100)).toEqual(landmarks);
  });
});
