import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RegistryRepository } from '../repositories/registry.repository';
import { AddService } from '../services/add.service';
import { AddHandler } from './add.handler';
import { ScriptedMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../services/runtime.service';
import { JoinService } from '../services/join.service';
import { RecordedMock as TransportMock } from '../../../shared/providers/transport/mocks/recorded.mock';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-handler-'));
  dirs.push(dir);
  return dir;
}

function handler(): AddHandler {
  const dir = tempDir();
  return new AddHandler(
    new JoinService(
      new AddService(
        new RegistryRepository(new FsAdapter(dir)),
        new MemoryMock(),
        new FsAdapter(dir),
        new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
      ),
      new TransportMock(),
    ),
  );
}

describe('AddHandler (validation)', () => {
  test('[CNADDH-VAL-U01] refuses an api-key account without the key', async () => {
    expect(
      await dispatch(handler(), { provider: 'codex', label: 'Trabalho', auth: 'api-key' }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'apiKey: Invalid input: expected string, received undefined',
      },
    });
  });

  test('[CNADDH-VAL-U02] refuses a provider no registered harness declares', async () => {
    expect(
      await dispatch(handler(), { provider: 'gemini', label: 'Casa', auth: 'subscription' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'unknown-harness', message: 'Nenhum harness registrado tem o id gemini.' },
    });
    expect(
      await dispatch(handler(), { provider: 'Gemini!', label: 'Casa', auth: 'subscription' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'provider: Use o id de um harness, em kebab-case.' },
    });
  });

  test('[CNADDH-VAL-U03] refuses a key on a subscription account', async () => {
    expect(
      await dispatch(handler(), {
        provider: 'codex',
        label: 'Casa',
        auth: 'subscription',
        apiKey: 'sk-1',
      }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "apiKey"' },
    });
  });

  test('[CNADDH-VAL-U04] refuses an empty label', async () => {
    expect(
      await dispatch(handler(), { provider: 'codex', label: '', auth: 'subscription' }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'label: Too small: expected string to have >=1 characters',
      },
    });
  });

  test('[CNADDH-VAL-U05] refuses an unknown way to sign in', async () => {
    expect(
      await dispatch(handler(), { provider: 'codex', label: 'Casa', auth: 'oauth' }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: "auth: Invalid discriminator value. Expected 'subscription' | 'api-key'",
      },
    });
  });
});
