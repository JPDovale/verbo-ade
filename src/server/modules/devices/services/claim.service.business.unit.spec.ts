import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { CodesRepository } from '../repositories/codes.repository';
import { PairedRepository } from '../repositories/paired.repository';
import { ClaimService } from './claim.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-claim-'));
  dirs.push(dir);
  return dir;
}

/** `2026-11-26T12:00:00.000Z`, em milissegundos. */
const NOW = 1_795_694_400_000;
const INSTANT = '2026-11-26T12:00:00.000Z';
const broken = { code: 'io', message: 'disco cheio' };
const refused = {
  ok: false,
  error: { code: 'invalid-code', message: 'Código de pareamento inválido ou vencido.' },
};

/** O serviço sobre uma pasta com os códigos dados, e o que ele usa. */
function setup(
  options: {
    readonly secrets?: MemoryMock;
    readonly clock?: ScriptedMock;
    readonly keys?: ScriptedMock;
  } = {},
) {
  const documents = new FsAdapter(tempDir());
  const codes = new CodesRepository(documents);
  codes.replace([
    { code: 'A1B2-C3D4', until: NOW + 1 },
    { code: 'GONE-0000', until: NOW },
  ]);
  const secrets = options.secrets ?? new MemoryMock();
  const devices = new PairedRepository(documents, secrets);
  const service = new ClaimService(
    codes,
    devices,
    options.clock ?? new ScriptedMock(INSTANT, ['d1']),
    options.keys ?? new ScriptedMock(INSTANT, ['segredo']),
  );
  return { codes, devices, secrets, service };
}

function failing(error: AppError, where: 'now' | 'token'): ScriptedMock {
  return new ScriptedMock(INSTANT, [], { [where]: error });
}

describe('ClaimService', () => {
  test('[CLAIM-BUS-U01] trades a valid code for the token of a new device', () => {
    const { codes, devices, secrets, service } = setup();
    expect(service.execute('A1B2-C3D4', 'Notebook')).toStrictEqual({ ok: true, value: 'segredo' });
    expect(devices.all()).toStrictEqual({
      ok: true,
      value: [{ id: 'd1', name: 'Notebook', paired: INSTANT, seen: INSTANT }],
    });
    expect(secrets.read('device-d1')).toStrictEqual({ ok: true, value: 'segredo' });
    expect(codes.all()).toStrictEqual({ ok: true, value: [] });
  });

  test('[CLAIM-BUS-U02] accepts the code as typed: lower case, with spaces, without the hyphen', () => {
    const { service } = setup();
    expect(service.execute(' a1b2 c3d4 ', 'Notebook')).toStrictEqual({
      ok: true,
      value: 'segredo',
    });
  });

  test('[CLAIM-BUS-U03] the code is single use', () => {
    const { service } = setup({ keys: new ScriptedMock(INSTANT, ['segredo', 'outro']) });
    service.execute('A1B2-C3D4', 'Notebook');
    expect(service.execute('A1B2-C3D4', 'Outro')).toStrictEqual(refused);
  });

  test('[CLAIM-BUS-U04] an unknown or an expired code is refused the same way, pairing nothing', () => {
    const { codes, devices, service } = setup();
    expect(service.execute('ZZZZ-9999', 'Notebook')).toStrictEqual(refused);
    expect(service.execute('GONE-0000', 'Notebook')).toStrictEqual(refused);
    expect(devices.all()).toStrictEqual({ ok: true, value: [] });
    expect(codes.all()).toStrictEqual({
      ok: true,
      value: [
        { code: 'A1B2-C3D4', until: NOW + 1 },
        { code: 'GONE-0000', until: NOW },
      ],
    });
  });

  test('[CLAIM-BUS-U05] passes on a failure of the clock before spending the code', () => {
    const { codes, service } = setup({ clock: failing(broken, 'now') });
    expect(service.execute('A1B2-C3D4', 'Notebook')).toStrictEqual({ ok: false, error: broken });
    expect(codes.all()).toStrictEqual({
      ok: true,
      value: [
        { code: 'A1B2-C3D4', until: NOW + 1 },
        { code: 'GONE-0000', until: NOW },
      ],
    });
  });

  test('[CLAIM-BUS-U06] passes on a failure to make the id or the token of the device', () => {
    const noId = setup({ clock: new ScriptedMock(INSTANT, []) });
    const noToken = setup({ keys: failing(broken, 'token') });
    expect(noId.service.execute('A1B2-C3D4', 'Notebook')).toStrictEqual({
      ok: false,
      error: { code: 'no-token', message: 'O relógio de mentira não tem mais tokens.' },
    });
    expect(noToken.service.execute('A1B2-C3D4', 'Notebook')).toStrictEqual({
      ok: false,
      error: broken,
    });
  });

  test('[CLAIM-BUS-U07] a token that does not reach the vault pairs no device', () => {
    const { devices, service } = setup({ secrets: new MemoryMock({}, { save: broken }) });
    expect(service.execute('A1B2-C3D4', 'Notebook')).toStrictEqual({ ok: false, error: broken });
    expect(devices.all()).toStrictEqual({ ok: true, value: [] });
  });
});
