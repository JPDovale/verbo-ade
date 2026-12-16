import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ReadOnlyMock } from '../../../shared/providers/documents/mocks/read-only.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { LinkedRepository } from '../repositories/linked.repository';
import { AddService } from '../services/add.service';
import { AddHandler } from './add.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remotes-add-contract-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('AddHandler (contract)', () => {
  test('[ADD-CTR-U01] serves the add operation of the remotes contract', () => {
    const linked = new LinkedRepository(new FsAdapter(folder()));
    expect(new AddHandler(new AddService(linked, new RecordedMock())).contract).toBe(
      remotesContract.add,
    );
  });

  test('[ADD-CTR-U02] what comes back through the transport is the output of the contract', async () => {
    const linked = new LinkedRepository(new FsAdapter(folder()));
    const handler = new AddHandler(new AddService(linked, new RecordedMock()));
    expect(
      await dispatch(handler, { name: 'Homelab', host: '192.168.0.10', user: 'ana', port: 2222 }),
    ).toStrictEqual({
      ok: true,
      value: { id: 'homelab', name: 'Homelab', host: '192.168.0.10', user: 'ana', port: 2222 },
    });
  });

  test('[ADD-CTR-U03] a write that fails comes back through the transport as the error', async () => {
    const error = { code: 'io-failed', message: 'disco cheio' };
    const linked = new LinkedRepository(new ReadOnlyMock(new FsAdapter(folder()), error));
    const handler = new AddHandler(new AddService(linked, new RecordedMock()));
    expect(
      await dispatch(handler, { name: 'Homelab', host: 'srv', user: null, port: null }),
    ).toStrictEqual({ ok: false, error });
  });
});
