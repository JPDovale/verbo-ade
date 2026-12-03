import { describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/meter/mocks/fixed.mock';
import { UsageService } from './usage.service';

const GB = 1024 ** 3;

describe('UsageService', () => {
  test('[MCUSGS-BUS-U01] the CPU is the share of the whole machine, and the memory is the used and the total', () => {
    const meter = new FixedMock({}, { cores: 8, memory: 32 * GB }, { cpu: 200, memory: 12 * GB });
    expect(new UsageService(meter).execute()).toStrictEqual({
      ok: true,
      value: { cpu: 25, cores: 8, memory: { used: 12 * GB, total: 32 * GB } },
    });
  });

  test('[MCUSGS-BUS-U02] never past the whole machine, in CPU or in memory', () => {
    const meter = new FixedMock({}, { cores: 2, memory: 4 * GB }, { cpu: 230, memory: 5 * GB });
    expect(new UsageService(meter).execute()).toStrictEqual({
      ok: true,
      value: { cpu: 100, cores: 2, memory: { used: 4 * GB, total: 4 * GB } },
    });
  });

  test('[MCUSGS-BUS-U03] an idle machine spends nothing', () => {
    expect(new UsageService(new FixedMock()).execute()).toStrictEqual({
      ok: true,
      value: { cpu: 0, cores: 1, memory: { used: 0, total: GB } },
    });
  });
});
