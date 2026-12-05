import type { BindingsRepository } from './repositories/bindings.repository';
import type { RegistryRepository } from './repositories/registry.repository';
import type { AccountService } from './services/account.service';
import type { RuntimeService } from './services/runtime.service';

export type { Account } from './services/account.service';

/** As contas registradas: achar uma e a lista. */
export type RegistryPort = Pick<RegistryRepository, 'find' | 'list'>;

/** As ligações dos agentes com as contas: todas, e ligar (ou soltar) um agente. */
export type BindingsPort = Pick<BindingsRepository, 'all' | 'bind'>;

/** A conta (com os segredos) de um chat. */
export type AccountPort = Pick<AccountService, 'execute'>;

/** Os harnesses: o que cada um aceita e o adapter de um runtime. */
export type RuntimePort = Pick<RuntimeService, 'descriptors' | 'execute'>;
