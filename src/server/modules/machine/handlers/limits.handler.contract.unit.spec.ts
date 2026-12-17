import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { machineContract } from '../../../../shared/contracts/machine.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LimitsRepository } from '../repositories/limits.repository';
import { LimitsService } from '../services/limits.service';
import { LimitsHandler } from './limits.handler';

const roots: string[] = [];

function handler(): LimitsHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-machine-limits-contract-'));
  roots.push(dir);
  return new LimitsHandler(new LimitsService(new LimitsRepository(new FsAdapter(dir))));
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('LimitsHandler (contract)', () => {
  test('[MCLMS-CTR-U01] serves the limits operation of the machine contract', () => {
    expect(handler().contract).toBe(machineContract.limits);
  });

  test('[MCLMS-CTR-U02] what comes back through the transport is the output of the contract', async () => {
    expect(await dispatch(handler(), {})).toStrictEqual({
      ok: true,
      value: { tests: null, sandboxes: null, commands: null, background: 8 },
    });
  });
});
