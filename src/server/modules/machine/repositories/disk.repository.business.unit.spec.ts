import { describe, expect, test } from 'vitest';
import { DiskRepository } from './disk.repository';

const PRIVATE = { kind: 'private', used: 40, free: 60, total: 100 } as const;
const CONTAINERS = { kind: 'containers', used: 90, free: 10, total: 100 } as const;

describe('DiskRepository', () => {
  test('[DISK-BUS-U01] before the first reading, nothing', () => {
    expect(new DiskRepository().read()).toBe(null);
  });

  test('[DISK-BUS-U02] keeps the reading written, and a new one replaces it whole', () => {
    const disk = new DiskRepository();
    disk.write([CONTAINERS, PRIVATE]);
    expect(disk.read()).toStrictEqual([CONTAINERS, PRIVATE]);
    disk.write([PRIVATE]);
    expect(disk.read()).toStrictEqual([PRIVATE]);
  });
});
