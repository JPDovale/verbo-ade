import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordsRepository } from '../repositories/records.repository';
import { OwnService } from './own.service';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function records(): RecordsRepository {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-own-'));
  roots.push(dir);
  return new RecordsRepository(new FsAdapter(dir));
}

const BASE: SandboxRecord = {
  id: 'filtro-t1',
  project: '/repos/loja',
  name: 'Filtro',
  path: '/copias/filtro-t1',
  from: 'main',
  branch: 'verbo/filtro',
  ports: {},
  open: null,
  prepared: false,
  created: '2026-12-01T10:00:00.000Z',
  kind: 'task',
  chat: 'pessoa',
};

describe('OwnService', () => {
  test('[SBOWNS-BUS-U01] the newest worktree the chat created is its copy', () => {
    const repository = records();
    repository.put(BASE);
    repository.put({ ...BASE, id: 'datas-t1', path: '/copias/datas-t1', branch: 'verbo/datas' });
    expect(new OwnService(repository).execute('pessoa')).toStrictEqual({
      ok: true,
      value: { path: '/copias/datas-t1', branch: 'verbo/datas', from: 'main' },
    });
  });

  test('[SBOWNS-BUS-U02] another chat’s worktree, a sandbox it only started, or a detached one is no copy of its own', () => {
    const repository = records();
    repository.put({ ...BASE, chat: 'outro' });
    repository.put({ ...BASE, id: 'raiz-t1', path: '/repos/loja', kind: 'sandbox' });
    repository.put({ ...BASE, id: 'solta-t1', path: '/copias/solta-t1', branch: null });
    expect(new OwnService(repository).execute('pessoa')).toStrictEqual({ ok: true, value: null });
  });
});
