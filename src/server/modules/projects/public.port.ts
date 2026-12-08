import type { ManifestsRepository } from './repositories/manifests.repository';
import type { OpenedRepository } from './repositories/opened.repository';
import type { PeopleRepository } from './repositories/people.repository';
import type { BranchesService } from './services/branches.service';
import type { CastService } from './services/cast.service';
import type { ContextService } from './services/context.service';
import type { FoldersService } from './services/folders.service';
import type { MineService } from './services/mine.service';
import type { PersonService } from './services/person.service';

export type { Branches } from './services/branches.service';
export type { Nearby } from './services/context.service';

/** O `verbo.yaml` de cada projeto, só para ler. */
export type ManifestsPort = Pick<ManifestsRepository, 'read'>;

/** Os projetos abertos nesta máquina. */
export type OpenedPort = Pick<OpenedRepository, 'all'>;

/** O arquivo de cada pessoa no projeto: os gatilhos ligados por ela. */
export type PeoplePort = Pick<PeopleRepository, 'armed' | 'arm'>;

/** As branches do projeto e a regra de nomes delas. */
export type BranchesPort = Pick<BranchesService, 'execute'>;

/** O elenco do projeto: os agentes que a pessoa usa nele. */
export type CastPort = Pick<CastService, 'execute'>;

/** As outras pastas do contexto de uma pasta, das que estão nesta máquina. */
export type ContextPort = Pick<ContextService, 'execute'>;

/** As outras pastas do contexto de um projeto, com onde cada uma está nesta máquina. */
export type FoldersPort = Pick<FoldersService, 'execute'>;

/** O que é da pessoa no projeto. */
export type MinePort = Pick<MineService, 'execute'>;

/** Quem é a pessoa num projeto (pelo git). */
export type PersonPort = Pick<PersonService, 'execute'>;
