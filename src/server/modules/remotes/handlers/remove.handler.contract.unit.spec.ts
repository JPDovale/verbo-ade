import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { LinkedRepository } from '../repositories/linked.repository';
import { RemoveService } from '../services/remove.service';
import { RemoveHandler } from './remove.handler';

const roots: string[] = [];

/** O handler numa pasta privada com uma máquina ligada. */
function handlerOf(): RemoveHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remotes-remove-contract-'));
  roots.push(dir);
  const linked = new LinkedRepository(new FsAdapter(dir));
  linked.write([{ id: 'build', name: 'Build', host: '10.0.0.7', user: null, port: null }]);
  return new RemoveHandler(new RemoveService(linked, new RecordedMock()));
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('RemoveHandler (contract)', () => {
  test('[REMO1-CTR-U01] serves the remove operation of the remotes contract', () => {
    expect(handlerOf().contract).toBe(remotesContract.remove);
  });

  test('[REMO1-CTR-U02] what comes back through the transport is the output of the contract', async () => {
    expect(await dispatch(handlerOf(), { id: 'build' })).toStrictEqual({
      ok: true,
      value: { id: 'build' },
    });
  });

  test('[REMO1-CTR-U03] an id that is not in the list comes back through the transport as not-found', async () => {
    expect(await dispatch(handlerOf(), { id: 'cloud' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Nenhuma máquina remota com o id cloud.' },
    });
  });
});
