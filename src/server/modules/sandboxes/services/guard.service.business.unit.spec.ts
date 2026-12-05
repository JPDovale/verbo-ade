import { describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { GuardService } from './guard.service';

const COPY = '/copias/busca';

function guard(current: string | null): GuardService {
  return new GuardService(new FixedMock([COPY], 'Ana Souza', { all: ['main'], current }));
}

const HINT =
  'Volte com `git checkout verbo/busca` antes de seguir. Para comparar com outro commit, não mude o HEAD da cópia: use `git worktree add --detach` noutra pasta.';

describe('GuardService', () => {
  test('[SBGRDS-BUS-U01] a copy on the branch of the task goes on', async () => {
    expect(await guard('verbo/busca').execute(COPY, 'verbo/busca')).toStrictEqual({
      ok: true,
      value: true,
    });
  });

  test('[SBGRDS-BUS-U02] a detached HEAD or another branch stops the task, saying how to go back', async () => {
    expect(await guard(null).execute(COPY, 'verbo/busca')).toStrictEqual({
      ok: false,
      error: {
        code: 'off-branch',
        message: `A cópia de trabalho ${COPY} está com o HEAD solto, e a tarefa é na branch verbo/busca. ${HINT}`,
      },
    });
    expect(await guard('main').execute(COPY, 'verbo/busca')).toStrictEqual({
      ok: false,
      error: {
        code: 'off-branch',
        message: `A cópia de trabalho ${COPY} está na branch main, e a tarefa é na branch verbo/busca. ${HINT}`,
      },
    });
  });

  test('[SBGRDS-BUS-U03] a folder git does not know is the error of git', async () => {
    expect(await guard('main').execute('/fora', 'verbo/busca')).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: '/fora não está num repositório git.' },
    });
  });
});
