import { describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { ScriptedMock } from '../../../shared/providers/gpu/mocks/scripted.mock';
import { FixedMock } from '../../../shared/providers/meter/mocks/fixed.mock';
import { UsageService } from '../services/usage.service';
import { UsageHandler } from './usage.handler';
import { DiskRepository } from '../repositories/disk.repository';
import { GpuRepository } from '../repositories/gpu.repository';

const GB = 1024 ** 3;

describe('UsageHandler', () => {
  test('[MCUSG-BUS-U01] answers how much the machine spends through the service', async () => {
    const meter = new FixedMock({}, { cores: 4, memory: 16 * GB }, { cpu: 150, memory: 6 * GB });
    expect(
      await new UsageHandler(
        new UsageService(meter, new DiskRepository(), new ScriptedMock(), new GpuRepository()),
      ).handle({}),
    ).toStrictEqual({
      ok: true,
      value: { cpu: 37.5, cores: 4, memory: { used: 6 * GB, total: 16 * GB } },
    });
  });

  test('[MCUSG-BUS-U02] on a machine with a GPU, the answer carries its use and memory', async () => {
    const gpu = new ScriptedMock([
      ok([{ name: 'GeForce RTX 4090', used: 37, memory: { used: 8 * GB, total: 24 * GB } }]),
    ]);
    expect(
      await new UsageHandler(
        new UsageService(new FixedMock(), new DiskRepository(), gpu, new GpuRepository()),
      ).handle({}),
    ).toStrictEqual({
      ok: true,
      value: {
        cpu: 0,
        cores: 1,
        memory: { used: 0, total: GB },
        gpu: [{ name: 'GeForce RTX 4090', used: 37, memory: { used: 8 * GB, total: 24 * GB } }],
      },
    });
  });
});
