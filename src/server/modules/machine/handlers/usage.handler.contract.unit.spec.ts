import { describe, expect, test } from 'vitest';
import { machineContract } from '../../../../shared/contracts/machine.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { ScriptedMock } from '../../../shared/providers/gpu/mocks/scripted.mock';
import { FixedMock } from '../../../shared/providers/meter/mocks/fixed.mock';
import { UsageService } from '../services/usage.service';
import { UsageHandler } from './usage.handler';
import { DiskRepository } from '../repositories/disk.repository';
import { GpuRepository } from '../repositories/gpu.repository';

function handler(disk = new DiskRepository(), gpu = new ScriptedMock()): UsageHandler {
  return new UsageHandler(
    new UsageService(
      new FixedMock({}, { cores: 2, memory: 8 }, { cpu: 50, memory: 2 }),
      disk,
      gpu,
      new GpuRepository(),
    ),
  );
}

describe('UsageHandler (contract)', () => {
  test('[MCUSG-CTR-U01] serves the usage operation of the machine contract', () => {
    expect(handler().contract).toBe(machineContract.usage);
  });

  test('[MCUSG-CTR-U02] what comes back through the transport is the output of the contract', async () => {
    expect(await dispatch(handler(), {})).toStrictEqual({
      ok: true,
      value: { cpu: 25, cores: 2, memory: { used: 2, total: 8 } },
    });
  });

  test('[MCUSG-CTR-U03] with a reading of the disks, the disks pass through the contract too', async () => {
    const disk = new DiskRepository();
    disk.write([{ kind: 'private', used: 3, free: 5, total: 10 }]);
    expect(await dispatch(handler(disk), {})).toStrictEqual({
      ok: true,
      value: {
        cpu: 25,
        cores: 2,
        memory: { used: 2, total: 8 },
        disk: [{ kind: 'private', used: 3, free: 5, total: 10 }],
      },
    });
  });

  test('[MCUSG-CTR-U04] with a GPU, the GPUs pass through the contract too, the most used first', async () => {
    const gpu = new ScriptedMock([
      ok([
        { name: 'A100', used: 40, memory: { used: 2, total: 8 } },
        { name: 'A100', used: 90, memory: { used: 6, total: 8 } },
      ]),
    ]);
    expect(await dispatch(handler(new DiskRepository(), gpu), {})).toStrictEqual({
      ok: true,
      value: {
        cpu: 25,
        cores: 2,
        memory: { used: 2, total: 8 },
        gpu: [
          { name: 'A100', used: 90, memory: { used: 6, total: 8 } },
          { name: 'A100', used: 40, memory: { used: 2, total: 8 } },
        ],
      },
    });
  });

  test('[MCUSG-CTR-U05] without a GPU, the answer has no gpu field and still passes through the contract', async () => {
    expect(
      await dispatch(handler(new DiskRepository(), new ScriptedMock([ok(null)])), {}),
    ).toStrictEqual({ ok: true, value: { cpu: 25, cores: 2, memory: { used: 2, total: 8 } } });
  });
});
