import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { LinkedRepository } from '../repositories/linked.repository';
import { ListService } from './list.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remotes-list-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const HOMELAB = { id: 'homelab', name: 'Homelab', host: 'homelab.local', user: 'ana', port: 2222 };
const BUILD = { id: 'build', name: 'Build', host: '10.0.0.7', user: null, port: null };

describe('ListService', () => {
  test('[LIST2-BUS-U01] the linked machines, in the order they were linked', () => {
    const linked = new LinkedRepository(new FsAdapter(folder()));
    linked.write([HOMELAB, BUILD]);
    expect(new ListService(linked).execute()).toStrictEqual({
      ok: true,
      value: [HOMELAB, BUILD],
    });
  });

  test('[LIST2-BUS-U02] with no machine linked, an empty list', () => {
    const linked = new LinkedRepository(new FsAdapter(folder()));
    expect(new ListService(linked).execute()).toStrictEqual({ ok: true, value: [] });
  });

  test('[LIST2-BUS-U03] a list that cannot be read comes back as the error', () => {
    const error = { code: 'io-failed', message: 'sem permissão' };
    const linked = new LinkedRepository(
      new FaultyMock(new FsAdapter(folder()), { 'remotes.yaml': error }),
    );
    expect(new ListService(linked).execute()).toStrictEqual({ ok: false, error });
  });
});
