import { CancelHandler } from '../modules/code-host/handlers/cancel.handler';
import { DescribeHandler } from '../modules/code-host/handlers/describe.handler';
import { FinishHandler } from '../modules/code-host/handlers/finish.handler';
import { ListHandler } from '../modules/code-host/handlers/list.handler';
import { LoginHandler } from '../modules/code-host/handlers/login.handler';
import { RemoveHandler } from '../modules/code-host/handlers/remove.handler';
import { AccountsRepository } from '../modules/code-host/repositories/accounts.repository';
import { FlowsRepository } from '../modules/code-host/repositories/flows.repository';
import { PullsRepository } from '../modules/code-host/repositories/pulls.repository';
import { BranchPullService } from '../modules/code-host/services/branch-pull.service';
import { CancelService } from '../modules/code-host/services/cancel.service';
import { DescribeService } from '../modules/code-host/services/describe.service';
import { FinishService } from '../modules/code-host/services/finish.service';
import { ListService } from '../modules/code-host/services/list.service';
import { LoginService } from '../modules/code-host/services/login.service';
import { RemoveService } from '../modules/code-host/services/remove.service';
import { inheritedEnv } from '../shared/config/env';
import { GithubCliAdapter } from '../shared/providers/code-host/adapters/github-cli.adapter';
import { ChildProcessAdapter } from '../shared/providers/processes/adapters/child-process.adapter';
import { GhAdapter } from '../shared/providers/tracker/adapters/gh.adapter';
import type { Assembled, Base } from './base';

/**
 * O que a hospedagem do código expõe: o `gh` (uma instância só, com o orçamento da cota de cada
 * conta), as issues pelo `gh`, as contas dele, o PR da branch de uma pasta e o estado dos PRs (os
 * eventos do app o vencem).
 */
export interface CodeHost {
  readonly host: GithubCliAdapter;
  readonly tracker: GhAdapter;
  readonly accounts: AccountsRepository;
  readonly pulls: BranchPullService;
  readonly known: PullsRepository;
}

/**
 * A hospedagem do código desta máquina, o GitHub pelo `gh`: as contas, cada uma numa pasta da pasta
 * privada (`github/<id>`), que o `gh` usa como `GH_CONFIG_DIR`; o login é o fluxo de dispositivo,
 * pelo navegador da pessoa.
 */
export function codeHost(base: Base): Assembled<CodeHost> {
  const runner = new ChildProcessAdapter();
  const host = new GithubCliAdapter({ runner, baseEnv: inheritedEnv() });
  const accounts = new AccountsRepository(base.documents, host);
  const flows = new FlowsRepository();
  const known = new PullsRepository();
  return {
    handlers: [
      new DescribeHandler(new DescribeService(host)),
      new ListHandler(new ListService(accounts)),
      new LoginHandler(new LoginService(accounts, host, flows, base.clock)),
      new FinishHandler(new FinishService(flows, host, accounts, base.transport)),
      new CancelHandler(new CancelService(flows, accounts, base.transport)),
      new RemoveHandler(new RemoveService(accounts, base.transport)),
    ],
    jobs: [],
    exports: {
      host,
      tracker: new GhAdapter({ runner, baseEnv: inheritedEnv() }),
      accounts,
      pulls: new BranchPullService(host, accounts, base.clock, known),
      known,
    },
  };
}
