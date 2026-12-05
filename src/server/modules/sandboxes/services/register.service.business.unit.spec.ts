import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { RecordsRepository } from '../repositories/records.repository';
import { RegisterService } from './register.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-register-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const AT = '2026-11-26T12:00:00.000Z';

/** O repositório `/repos/loja` (com a worktree de uma tarefa dentro), na branch dada, e o serviço. */
function world(current: string | null = 'verbo/busca-t9') {
  const copies = folder();
  const records = new RecordsRepository(new FsAdapter(folder()));
  const git = new FixedGit(['/repos/loja'], 'Ana', { all: ['main'], current });
  const register = new RegisterService(records, git, new FsAdapter(copies), new FixedClock(AT));
  return { copies, records, register };
}

describe('RegisterService', () => {
  test('[REGIST-BUS-U01] a folder gets a sandbox on the branch it is on, with the docker folder among the sandboxes', async () => {
    const { copies, records, register } = world();
    const record = {
      id: 'verbo-busca-t9-t1',
      project: '/repos/loja',
      name: 'verbo/busca-t9',
      path: '/repos/loja/copias/busca',
      from: 'verbo/busca-t9',
      branch: 'verbo/busca-t9',
      ports: {},
      open: null,
      prepared: false,
      created: AT,
      kind: 'sandbox',
      sidecar: join(copies, 'verbo-busca-t9-t1.docker'),
    };
    expect(await register.execute('/repos/loja/copias/busca')).toStrictEqual({
      ok: true,
      value: record,
    });
    expect(records.all()).toStrictEqual({ ok: true, value: [record] });
  });

  test('[REGIST-BUS-U02] a folder that already has its sandbox gets the same one; a test slot does not count', async () => {
    const { records, register } = world();
    const first = await register.execute('/repos/loja');
    expect(await register.execute('/repos/loja')).toStrictEqual(first);
    records.put({
      id: 'tests-loja-1-abc',
      project: '/repos/loja',
      name: 'tests-1',
      path: '/repos/loja/vaga',
      from: 'foto-1',
      branch: null,
      ports: {},
      open: null,
      prepared: false,
      created: AT,
      kind: 'slot',
    });
    const slot = await register.execute('/repos/loja/vaga');
    expect(slot.ok && slot.value.kind).toBe('sandbox');
  });

  test('[REGIST-BUS-U03] a folder with a detached HEAD is named by the folder, from HEAD', async () => {
    const { copies, register } = world(null);
    expect(await register.execute('/repos/loja')).toStrictEqual({
      ok: true,
      value: {
        id: 'loja-t1',
        project: '/repos/loja',
        name: 'loja',
        path: '/repos/loja',
        from: 'HEAD',
        branch: null,
        ports: {},
        open: null,
        prepared: false,
        created: AT,
        kind: 'sandbox',
        sidecar: join(copies, 'loja-t1.docker'),
      },
    });
  });

  test('[REGIST-BUS-U04] a folder outside a repository registers nothing', async () => {
    const { records, register } = world();
    expect(await register.execute('/fora')).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: '/fora não está num repositório git.' },
    });
    expect(records.all()).toStrictEqual({ ok: true, value: [] });
  });
});
