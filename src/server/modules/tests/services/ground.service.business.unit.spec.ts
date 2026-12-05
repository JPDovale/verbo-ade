import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { GrantsRepository } from '../../approvals/repositories/grants.repository';
import { ExposeService } from '../../approvals/services/expose.service';
import { GuardService } from '../../sandboxes/services/guard.service';
import { GroundService } from './ground.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const LOJA = '/projetos/loja';
const GIT = new FixedGit([LOJA], 'Ana Souza', { all: ['verbo/banco'], current: 'verbo/banco' });

/** A pasta privada das aprovações (a última montada), e o caminho da cópia da branch do banco nela. */
let dir = '';
const viewOf = (): string => join(dir, 'approvals', 'projetos-loja-verbo-banco.json');

/** As aprovações numa pasta privada nova, com uma na branch do banco. */
function grants(): GrantsRepository {
  dir = mkdtempSync(join(tmpdir(), 'verbo-ground-'));
  roots.push(dir);
  const repository = new GrantsRepository(new FsAdapter(dir));
  repository.add(LOJA, 'verbo/banco', {
    by: 'ana-souza',
    at: '2026-12-03T10:00:00.000Z',
    chat: 'polaris-1',
    items: ['a.spec.ts [testes-preservacao] spec apagado'],
  });
  return repository;
}

describe('GroundService', () => {
  test('[AGGRND-BUS-U01] the scripts get the base in VERBO_BASE and, on a branch with approvals, VERBO_APPROVALS', async () => {
    const ground = new GroundService(new GuardService(GIT), new ExposeService(GIT, grants()));
    const place = { cwd: LOJA, project: LOJA, base: 'features', branch: 'verbo/banco' };
    expect(await ground.execute(place)).toStrictEqual({
      ok: true,
      value: {
        VERBO_BASE: 'features',
        VERBO_APPROVALS: viewOf(),
      },
    });
  });

  test('[AGGRND-BUS-U02] without a branch, a base or approvals, only what there is goes', async () => {
    const ground = new GroundService(new GuardService(GIT), new ExposeService(GIT, grants()));
    expect(await ground.execute({ cwd: LOJA, project: LOJA, base: null })).toStrictEqual({
      ok: true,
      value: {},
    });
    expect(
      await new GroundService(new GuardService(GIT)).execute({
        cwd: LOJA,
        project: LOJA,
        base: 'features',
        branch: 'verbo/banco',
      }),
    ).toStrictEqual({ ok: true, value: { VERBO_BASE: 'features' } });
  });

  test('[AGGRND-BUS-U03] a copy off the branch of the task is the error of the guard', async () => {
    const ground = new GroundService(new GuardService(GIT), new ExposeService(GIT, grants()));
    expect(
      await ground.execute({ cwd: LOJA, project: LOJA, base: 'features', branch: 'verbo/outra' }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'off-branch',
        message: `A cópia de trabalho ${LOJA} está na branch verbo/banco, e a tarefa é na branch verbo/outra. Volte com \`git checkout verbo/outra\` antes de seguir. Para comparar com outro commit, não mude o HEAD da cópia: use \`git worktree add --detach\` noutra pasta.`,
      },
    });
  });
});
