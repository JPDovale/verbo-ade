import { describe, expect, test } from 'vitest';
import { negotiate } from './protocol';

describe('negotiate', () => {
  test('[PROTOC-BUS-U01] the two ends talk in the newest version both speak', () => {
    expect(negotiate({ min: 2, max: 4 }, { min: 1, max: 3 })).toBe(3);
    expect(negotiate({ min: 2, max: 2 }, { min: 2, max: 5 })).toBe(2);
  });

  test('[PROTOC-BUS-U02] an older client says one version only, as a number', () => {
    expect(negotiate({ min: 2, max: 3 }, 2)).toBe(2);
    expect(negotiate({ min: 2, max: 3 }, 1)).toBe(undefined);
  });

  test('[PROTOC-BUS-U03] ranges that do not touch have no version in common', () => {
    expect(negotiate({ min: 4, max: 5 }, { min: 1, max: 3 })).toBe(undefined);
  });
});
