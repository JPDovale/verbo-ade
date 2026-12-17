import { describe, expect, test } from 'vitest';
import { machineContract } from '../../../../shared/contracts/machine.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock } from '../../../shared/providers/meter/mocks/fixed.mock';
import { UsageService } from '../services/usage.service';
import { UsageHandler } from './usage.handler';
import { DiskRepository } from '../repositories/disk.repository';

function handler(disk = new DiskRepository()): UsageHandler {
  return new UsageHandler(
    new UsageService(new FixedMock({}, { cores: 2, memory: 8 }, { cpu: 50, memory: 2 }), disk),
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
});
