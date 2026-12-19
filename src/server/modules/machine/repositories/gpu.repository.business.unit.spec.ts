import { describe, expect, test } from 'vitest';
import { GpuRepository } from './gpu.repository';

describe('GpuRepository', () => {
  test('[GPU-BUS-U01] before the first reading, nothing is known', () => {
    expect(new GpuRepository().read()).toBe('unknown');
  });

  test('[GPU-BUS-U02] keeps each state written, and a new one replaces it', () => {
    const known = new GpuRepository();
    known.write('checking');
    expect(known.read()).toBe('checking');
    known.write('present');
    expect(known.read()).toBe('present');
    known.write('absent');
    expect(known.read()).toBe('absent');
  });
});
