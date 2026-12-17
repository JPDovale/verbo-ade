import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { AccountsRepository } from '../repositories/accounts.repository';
import { FlowsRepository } from '../repositories/flows.repository';
import { CancelService } from '../services/cancel.service';
import { FinishService } from '../services/finish.service';
import { ListService } from '../services/list.service';
import { LoginService } from '../services/login.service';
import { RemoveService } from '../services/remove.service';
import { FinishHandler } from './finish.handler';
import { RecordedMock as TransportMock } from '../../../shared/providers/transport/mocks/recorded.mock';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-github-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/**
 * Uma pasta privada com a conta `github-t7` (ana) e o módulo inteiro: um login que termina bem
 * (quem entra é a bia) e os services.
 */
function world() {
  const dir = folder();
  const accounts = new AccountsRepository(new FsAdapter(dir), new ScriptedMock());
  accounts.put({ id: 'github-t7', login: 'ana' });
  const github = new ScriptedMock({ done: { ok: true, value: undefined }, whoami: ok('bia') });
  const flows = new FlowsRepository();
  return {
    dir,
    accounts,
    github,
    list: new ListService(accounts),
    login: new LoginService(accounts, github, flows, new FixedMock()),
    finish: new FinishService(flows, github, accounts, new TransportMock()),
    cancel: new CancelService(flows, accounts, new TransportMock()),
    remove: new RemoveService(accounts, new TransportMock()),
  };
}

describe('FinishHandler (github, validation)', () => {
  test('[GHFINH-VAL-U01] refuses an id that is not kebab-case', async () => {
    expect(await dispatch(new FinishHandler(world().finish), { id: 'github_t7' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });

  test('[GHFINH-VAL-U02] refuses an input without the id', async () => {
    expect(await dispatch(new FinishHandler(world().finish), {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Invalid input: expected string, received undefined',
      },
    });
  });
});
