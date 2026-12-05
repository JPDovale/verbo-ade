import type { GrantsRepository } from './repositories/grants.repository';
import type { AuthorityService } from './services/authority.service';
import type { ExposeService } from './services/expose.service';
import type { ScopeService } from './services/scope.service';

/** O registro de uma aprovação da pessoa numa branch. */
export type GrantsPort = Pick<GrantsRepository, 'add'>;

/** A branch e a pessoa a que um pedido de aprovação se refere. */
export type ScopePort = Pick<ScopeService, 'execute'>;

/** O que os agentes de uma branch sabem das aprovações dela. */
export type AuthorityPort = Pick<AuthorityService, 'execute'>;

/** O arquivo das aprovações de uma branch, que os evals e as baterias leem. */
export type ExposePort = Pick<ExposeService, 'execute'>;
