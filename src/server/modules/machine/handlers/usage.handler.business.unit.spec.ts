import { describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/meter/mocks/fixed.mock';
import { UsageService } from '../services/usage.service';
import { UsageHandler } from './usage.handler';
import { DiskRepository } from '../repositories/disk.repository';

const GB = 1024 ** 3;

describe('UsageHandler', () => {
  test('[MCUSG-BUS-U01] answers how much the machine spends through the service', async () => {
    const meter = new FixedMock({}, { cores: 4, memory: 16 * GB }, { cpu: 150, memory: 6 * GB });
    expect(
      await new UsageHandler(new UsageService(meter, new DiskRepository())).handle({}),
    ).toStrictEqual({
      ok: true,
      value: { cpu: 37.5, cores: 4, memory: { used: 6 * GB, total: 16 * GB } },
    });
  });
});
