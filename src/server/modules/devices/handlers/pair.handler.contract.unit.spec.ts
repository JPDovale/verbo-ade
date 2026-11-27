import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { devicesContract } from '../../../../shared/contracts/devices.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { CodesRepository } from '../repositories/codes.repository';
import { CodeService } from '../services/code.service';
import { PairHandler } from './pair.handler';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-devices-handler-'));
  dirs.push(dir);
  return dir;
}

function handler(): PairHandler {
  const codes = new CodesRepository(new FsAdapter(tempDir()));
  return new PairHandler(
    new CodeService(codes, new ScriptedMock('2026-11-26T12:00:00.000Z', ['a1b2c3d4'])),
  );
}

describe('PairHandler (contract)', () => {
  test('[PAIR-CTR-U01] serves the pair operation of the devices contract', () => {
    expect(handler().contract).toBe(devicesContract.pair);
  });

  test('[PAIR-CTR-U02] what comes back through the transport is the output of the contract', async () => {
    expect(await dispatch(handler(), {})).toStrictEqual({
      ok: true,
      value: { code: 'A1B2-C3D4', minutes: 10 },
    });
  });
});
