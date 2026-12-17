import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { LinkedRepository } from '../repositories/linked.repository';
import { ListService } from '../services/list.service';
import { ListHandler } from './list.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remotes-list-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const HOMELAB = { id: 'homelab', name: 'Homelab', host: 'homelab.local', user: 'ana', port: 2222 };
const BUILD = { id: 'build', name: 'Build', host: '10.0.0.7', user: null, port: null };

describe('ListHandler', () => {
  test('[LIST1-BUS-U01] the linked machines come through the service, in order', async () => {
    const linked = new LinkedRepository(new FsAdapter(folder()));
    linked.write([HOMELAB, BUILD]);
    expect(await new ListHandler(new ListService(linked)).handle({})).toStrictEqual({
      ok: true,
      value: { remotes: [HOMELAB, BUILD] },
    });
  });

  test('[LIST1-BUS-U02] with no machine linked, an empty list', async () => {
    const linked = new LinkedRepository(new FsAdapter(folder()));
    expect(await new ListHandler(new ListService(linked)).handle({})).toStrictEqual({
      ok: true,
      value: { remotes: [] },
    });
  });

  test('[LIST1-BUS-U03] a list that cannot be read comes back as the error', async () => {
    const error = { code: 'io-failed', message: 'sem permissão' };
    const linked = new LinkedRepository(
      new FaultyMock(new FsAdapter(folder()), { 'remotes.yaml': error }),
    );
    expect(await new ListHandler(new ListService(linked)).handle({})).toStrictEqual({
      ok: false,
      error,
    });
  });
});
