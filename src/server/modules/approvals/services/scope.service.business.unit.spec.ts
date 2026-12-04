import { describe, expect, test } from 'vitest';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { PersonService } from '../../projects/services/person.service';
import { ScopeService } from './scope.service';

const LOJA = '/projetos/loja';
const BRANCHES = { all: ['features', 'feat/banco'], current: 'features' };

/** O escopo com o git dado. */
function scopeOf(git: FixedGit): ScopeService {
  return new ScopeService(git, new PersonService(git));
}

describe('ScopeService', () => {
  test('[APSCOP-BUS-U01] an approval asked from a worktree belongs to the main project, the branch and the person', () => {
    const git = new FixedGit([LOJA], 'Ana Souza', BRANCHES);
    git.addWorktree(LOJA, `${LOJA}-banco`, { branch: 'feat/banco', from: 'feat/banco' });
    expect(scopeOf(git).execute(`${LOJA}-banco`, 'feat/banco')).toStrictEqual({
      ok: true,
      value: { project: LOJA, branch: 'feat/banco', by: 'ana-souza' },
    });
  });

  test('[APSCOP-BUS-U02] an unknown branch, a folder outside a repository or no user.name is refused', () => {
    const git = new FixedGit([LOJA], 'Ana Souza', BRANCHES);
    expect(scopeOf(git).execute(LOJA, 'feat/nada')).toStrictEqual({
      ok: false,
      error: { code: 'unknown-branch', message: `A branch feat/nada não existe em ${LOJA}.` },
    });
    expect(scopeOf(git).execute('/outro', 'feat/banco')).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: '/outro não está num repositório git.' },
    });
    expect(scopeOf(new FixedGit([LOJA], null, BRANCHES)).execute(LOJA, 'feat/banco')).toStrictEqual(
      {
        ok: false,
        error: {
          code: 'unknown-person',
          message: `O git de ${LOJA} não tem user.name: sem saber quem aprova, a aprovação não é registrada.`,
        },
      },
    );
  });
});
