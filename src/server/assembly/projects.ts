import { homedir } from 'node:os';
import { AddHandler } from '../modules/projects/handlers/add.handler';
import { AttachHandler } from '../modules/projects/handlers/attach.handler';
import { BaseHandler } from '../modules/projects/handlers/base.handler';
import { BranchesHandler } from '../modules/projects/handlers/branches.handler';
import { BrowseHandler } from '../modules/projects/handlers/browse.handler';
import { ChooseHandler } from '../modules/projects/handlers/choose.handler';
import { DetachHandler } from '../modules/projects/handlers/detach.handler';
import { FoldersHandler } from '../modules/projects/handlers/folders.handler';
import { ListHandler } from '../modules/projects/handlers/list.handler';
import { MineHandler } from '../modules/projects/handlers/mine.handler';
import { PickHandler } from '../modules/projects/handlers/pick.handler';
import { PromoteHandler } from '../modules/projects/handlers/promote.handler';
import { RemoveHandler } from '../modules/projects/handlers/remove.handler';
import { ManifestsRepository } from '../modules/projects/repositories/manifests.repository';
import { OpenedRepository } from '../modules/projects/repositories/opened.repository';
import { PeopleRepository } from '../modules/projects/repositories/people.repository';
import { StructureRepository } from '../modules/projects/repositories/structure.repository';
import { AddService } from '../modules/projects/services/add.service';
import { AttachService } from '../modules/projects/services/attach.service';
import { BaseService } from '../modules/projects/services/base.service';
import { BranchesService } from '../modules/projects/services/branches.service';
import { BrowseService } from '../modules/projects/services/browse.service';
import { CastService } from '../modules/projects/services/cast.service';
import { ChooseService } from '../modules/projects/services/choose.service';
import { DescribeService } from '../modules/projects/services/describe.service';
import { DetachService } from '../modules/projects/services/detach.service';
import { FoldersService } from '../modules/projects/services/folders.service';
import { ListService } from '../modules/projects/services/list.service';
import { LocateService } from '../modules/projects/services/locate.service';
import { MineService } from '../modules/projects/services/mine.service';
import { PersonService } from '../modules/projects/services/person.service';
import { PickService } from '../modules/projects/services/pick.service';
import { PrimaryService } from '../modules/projects/services/primary.service';
import { PromoteService } from '../modules/projects/services/promote.service';
import { RemoveService } from '../modules/projects/services/remove.service';
import { FsAdapter as DirectoriesAdapter } from '../shared/providers/directories/adapters/fs.adapter';
import type { Agents } from './agents';
import type { Assembled, Base } from './base';
import type { Connections } from './connections';

/**
 * O que os projetos expõem: os abertos nesta máquina, os manifestos, as pessoas (quem é a pessoa
 * desta máquina em cada projeto e o arquivo dela) e o elenco de agentes de cada projeto.
 */
export interface Projects {
  readonly opened: OpenedRepository;
  readonly manifests: ManifestsRepository;
  readonly people: PeopleRepository;
  readonly person: PersonService;
  readonly mine: MineService;
  readonly cast: CastService;
  readonly branches: BranchesService;
}

/**
 * Os projetos: repositórios git com a `.verbo` (os agentes e as salas deles passam pelos módulos de
 * agentes e salas), a lista dos abertos nesta máquina e o arquivo de cada pessoa em `.verbo/people/`.
 */
export function projects(
  base: Base,
  { definitions }: Agents,
  { registry, runtimes }: Connections,
): Assembled<Projects> {
  const { git } = base;
  const opened = new OpenedRepository(base.documents);
  const manifests = new ManifestsRepository(base.disk);
  const people = new PeopleRepository(base.disk, base.home);
  const person = new PersonService(git);
  const mine = new MineService(person, people);
  const cast = new CastService(definitions, mine);
  const branches = new BranchesService(git, manifests);
  const describe = new DescribeService(manifests, person);
  const locate = new LocateService(git, opened);
  const folders = new FoldersService(manifests, locate);
  return {
    handlers: [
      new ListHandler(new ListService(opened, describe, base.home)),
      new AddHandler(new AddService(git, manifests, opened, describe)),
      new RemoveHandler(new RemoveService(opened)),
      // As pastas do disco, a partir da pasta pessoal de quem roda o servidor (o diálogo de pasta
      // do sistema é da interface, e não enxerga uma máquina remota).
      new BrowseHandler(new BrowseService(new DirectoriesAdapter(homedir()))),
      new MineHandler(mine),
      new ChooseHandler(new ChooseService(person, people, definitions, runtimes)),
      new PickHandler(new PickService(person, people, cast, registry)),
      new BranchesHandler(branches),
      new BaseHandler(new BaseService(git, manifests, describe)),
      new FoldersHandler(folders, new PrimaryService(manifests, locate)),
      new AttachHandler(new AttachService(git, manifests, opened, folders)),
      new DetachHandler(new DetachService(manifests, folders)),
      new PromoteHandler(
        new PromoteService(git, manifests, opened, new StructureRepository(base.disk)),
      ),
    ],
    jobs: [],
    exports: { opened, manifests, people, person, mine, cast, branches },
  };
}
