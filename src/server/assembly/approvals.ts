import { GrantsRepository } from '../modules/approvals/repositories/grants.repository';
import { AuthorityService } from '../modules/approvals/services/authority.service';
import { ExposeService } from '../modules/approvals/services/expose.service';
import { ScopeService } from '../modules/approvals/services/scope.service';
import type { Assembled, Base } from './base';
import type { Projects } from './projects';

/**
 * O que as aprovações expõem: as que as pessoas dão por branch (na pasta privada, fora do git), o
 * escopo de um pedido, o arquivo que os evals e as baterias da branch leem e o que os agentes nela
 * sabem.
 */
export interface Approvals {
  readonly grants: GrantsRepository;
  readonly scope: ScopeService;
  readonly expose: ExposeService;
  readonly authority: AuthorityService;
}

/** As aprovações: sem operações próprias; o pedido é uma ferramenta dos chats. */
export function approvals(base: Base, { person }: Projects): Assembled<Approvals> {
  const { git } = base;
  const grants = new GrantsRepository(base.documents);
  return {
    handlers: [],
    jobs: [],
    exports: {
      grants,
      scope: new ScopeService(git, person),
      expose: new ExposeService(git, grants),
      authority: new AuthorityService(git, grants),
    },
  };
}
