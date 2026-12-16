import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { LinkedRepository } from '../repositories/linked.repository';
import { ListService } from '../services/list.service';
import { ListHandler } from './list.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remotes-list-contract-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const HOMELAB = { id: 'homelab', name: 'Homelab', host: 'homelab.local', user: 'ana', port: 2222 };

describe('ListHandler (contract)', () => {
  test('[LIST1-CTR-U01] serves the list operation of the remotes contract', () => {
    const linked = new LinkedRepository(new FsAdapter(folder()));
    expect(new ListHandler(new ListService(linked)).contract).toBe(remotesContract.list);
  });

  test('[LIST1-CTR-U02] what comes back through the transport is the output of the contract', async () => {
    const linked = new LinkedRepository(new FsAdapter(folder()));
    linked.write([HOMELAB]);
    expect(await dispatch(new ListHandler(new ListService(linked)), {})).toStrictEqual({
      ok: true,
      value: { remotes: [HOMELAB] },
    });
  });

  test('[LIST1-CTR-U03] a list that cannot be read comes back through the transport as the error', async () => {
    const error = { code: 'io-failed', message: 'sem permissão' };
    const linked = new LinkedRepository(
      new FaultyMock(new FsAdapter(folder()), { 'remotes.yaml': error }),
    );
    expect(await dispatch(new ListHandler(new ListService(linked)), {})).toStrictEqual({
      ok: false,
      error,
    });
  });
});
