import type { DefinitionsRepository } from './repositories/definitions.repository';

/** As definições dos agentes, só para ler: a lista, um agente e um script dos evals dele. */
export type DefinitionsPort = Pick<DefinitionsRepository, 'list' | 'read' | 'script'>;
