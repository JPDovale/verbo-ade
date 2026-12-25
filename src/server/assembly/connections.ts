import { AddHandler } from '../modules/connections/handlers/add.handler';
import { AnswerHandler } from '../modules/connections/handlers/answer.handler';
import { CancelHandler } from '../modules/connections/handlers/cancel.handler';
import { ConfigureHandler } from '../modules/connections/handlers/configure.handler';
import { FinishHandler } from '../modules/connections/handlers/finish.handler';
import { HarnessesHandler } from '../modules/connections/handlers/harnesses.handler';
import { ListHandler } from '../modules/connections/handlers/list.handler';
import { LoginHandler } from '../modules/connections/handlers/login.handler';
import { McpsHandler } from '../modules/connections/handlers/mcps.handler';
import { RemoveHandler } from '../modules/connections/handlers/remove.handler';
import { StatusHandler } from '../modules/connections/handlers/status.handler';
import { TestHandler } from '../modules/connections/handlers/test.handler';
import { ToolsHandler } from '../modules/connections/handlers/tools.handler';
import { UsageHandler } from '../modules/connections/handlers/usage.handler';
import { BindingsRepository } from '../modules/connections/repositories/bindings.repository';
import { LoginsRepository } from '../modules/connections/repositories/logins.repository';
import { McpsRepository } from '../modules/connections/repositories/mcps.repository';
import { RegistryRepository } from '../modules/connections/repositories/registry.repository';
import { AccountService } from '../modules/connections/services/account.service';
import { AddService } from '../modules/connections/services/add.service';
import { JoinService } from '../modules/connections/services/join.service';
import { LeaveService } from '../modules/connections/services/leave.service';
import { AnswerService } from '../modules/connections/services/answer.service';
import { CancelService } from '../modules/connections/services/cancel.service';
import { ConfigureService } from '../modules/connections/services/configure.service';
import { FinishService } from '../modules/connections/services/finish.service';
import { HarnessesService } from '../modules/connections/services/harnesses.service';
import { ListService } from '../modules/connections/services/list.service';
import { LoginService } from '../modules/connections/services/login.service';
import { McpsService } from '../modules/connections/services/mcps.service';
import { ModelsService } from '../modules/connections/services/models.service';
import { RemoveService } from '../modules/connections/services/remove.service';
import { RuntimeService } from '../modules/connections/services/runtime.service';
import { StatusService } from '../modules/connections/services/status.service';
import { TestService } from '../modules/connections/services/test.service';
import { ToolsService } from '../modules/connections/services/tools.service';
import { UsageService } from '../modules/connections/services/usage.service';
import type { Assembled, Base } from './base';
import { harnesses } from './harnesses';

/** O que as conexões expõem: o registro, os vínculos dos agentes, as contas e os harnesses. */
export interface Connections {
  readonly registry: RegistryRepository;
  readonly bindings: BindingsRepository;
  readonly accounts: AccountService;
  readonly runtimes: RuntimeService;
}

/**
 * As conexões: as contas dos harnesses (cada uma com o segredo no cofre), os logins em andamento, os
 * MCPs e os harnesses desta máquina. O login decide a cada chamada se volta por dispositivo: quando a
 * interface que pede é de outra máquina, ou sem interface nesta (`headless`), quem a usa é a de outra.
 */
export function connections(base: Base, headless: boolean): Assembled<Connections> {
  const { documents, secrets } = base;
  const registry = new RegistryRepository(documents);
  const bindings = new BindingsRepository(documents);
  const mcps = new McpsRepository(secrets);
  const accounts = new AccountService(registry, secrets, documents, mcps);
  const logins = new LoginsRepository();
  const [first, second] = harnesses(base.limits.longWait);
  const runtimes = new RuntimeService(first, second);
  const status = new StatusService(accounts, runtimes, registry);
  return {
    handlers: [
      new ListHandler(new ListService(registry)),
      new HarnessesHandler(
        new HarnessesService(
          runtimes,
          new ModelsService(registry, accounts, runtimes, base.transport),
          base.clock,
        ),
      ),
      new AddHandler(
        new JoinService(new AddService(registry, secrets, documents, runtimes), base.transport),
      ),
      new RemoveHandler(
        new LeaveService(new RemoveService(registry, secrets, documents, bindings), base.transport),
      ),
      new LoginHandler(new LoginService(accounts, runtimes, logins, { headless })),
      new AnswerHandler(new AnswerService(logins)),
      new FinishHandler(new FinishService(logins, status, base.transport)),
      new CancelHandler(new CancelService(logins)),
      new StatusHandler(status),
      new TestHandler(new TestService(accounts, runtimes)),
      new UsageHandler(new UsageService(registry, accounts, runtimes)),
      new McpsHandler(new McpsService(registry, mcps)),
      new ConfigureHandler(new ConfigureService(registry, mcps)),
      new ToolsHandler(new ToolsService(accounts, runtimes)),
    ],
    jobs: [],
    exports: { registry, bindings, accounts, runtimes },
  };
}
