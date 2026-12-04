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

/** As aprovações numa pasta privada nova, com uma na branch do banco. */
function grants(): GrantsRepository {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-ground-'));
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
  test('[AGGRND-BUS-U01] the scripts get the base in VERBO_BASE and, on a branch with approvals, VERBO_APPROVALS', () => {
    const ground = new GroundService(new GuardService(GIT), new ExposeService(GIT, grants()));
    const place = { cwd: LOJA, project: LOJA, base: 'features', branch: 'verbo/banco' };
    expect(ground.execute(place)).toStrictEqual({
      ok: true,
      value: {
        VERBO_BASE: 'features',
        VERBO_APPROVALS: expect.stringMatching(/approvals\/projetos-loja-verbo-banco\.json$/),
      },
    });
  });

  test('[AGGRND-BUS-U02] without a branch, a base or approvals, only what there is goes', () => {
    const ground = new GroundService(new GuardService(GIT), new ExposeService(GIT, grants()));
    expect(ground.execute({ cwd: LOJA, project: LOJA, base: null })).toStrictEqual({
      ok: true,
      value: {},
    });
    expect(
      new GroundService(new GuardService(GIT)).execute({
        cwd: LOJA,
        project: LOJA,
        base: 'features',
        branch: 'verbo/banco',
      }),
    ).toStrictEqual({ ok: true, value: { VERBO_BASE: 'features' } });
  });

  test('[AGGRND-BUS-U03] a copy off the branch of the task is the error of the guard', () => {
    const ground = new GroundService(new GuardService(GIT), new ExposeService(GIT, grants()));
    expect(
      ground.execute({ cwd: LOJA, project: LOJA, base: 'features', branch: 'verbo/outra' }),
    ).toMatchObject({ ok: false, error: { code: 'off-branch' } });
  });
});
