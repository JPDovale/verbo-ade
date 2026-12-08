import type { RecipesRepository } from './repositories/recipes.repository';
import type { RecordsRepository } from './repositories/records.repository';
import type { RunsRepository } from './repositories/runs.repository';
import type { AssignService } from './services/assign.service';
import type { GuardService } from './services/guard.service';
import type { OwnService } from './services/own.service';
import type { PickService } from './services/pick.service';
import type { PlanService } from './services/plan.service';
import type { PrepareService } from './services/prepare.service';
import type { ReachService } from './services/reach.service';
import type { RunService } from './services/run.service';
import type { StageService } from './services/stage.service';
import type { ToolboxService } from './services/toolbox.service';
import type { WorkplaceService } from './services/workplace.service';

/** As receitas dos projetos (`.verbo/sandbox.yaml`) e as variáveis delas. */
export type RecipesPort = Pick<RecipesRepository, 'read' | 'variables'>;

/** Os registros das cópias de trabalho (os sandboxes e as vagas dos testes). */
export type RecordsPort = Pick<RecordsRepository, 'all' | 'get' | 'put'>;

/** O que roda em cada cópia agora: o comando, a saída e o estado. */
export type RunsPort = Pick<
  RunsRepository,
  'append' | 'bind' | 'current' | 'forget' | 'log' | 'piece' | 'screen'
>;

/** Uma cópia de trabalho nova num projeto. */
export type AssignPort = Pick<AssignService, 'execute'>;

/** A guarda da pasta em que um agente trabalha. */
export type GuardPort = Pick<GuardService, 'execute'>;

/** A worktree que um chat criou para iterar. */
export type OwnPort = Pick<OwnService, 'execute'>;

/** A cópia de trabalho escolhida ao abrir um chat. */
export type PickPort = Pick<PickService, 'execute'>;

/** O plano de uma cópia: a receita, as portas e o ambiente. */
export type PlanPort = Pick<PlanService, 'execute'>;

/** Preparar uma cópia para subir (as portas e o estado). */
export type PreparePort = Pick<PrepareService, 'execute'>;

/** Rodar um comando numa cópia, com a saída no estado dela. */
export type RunPort = Pick<RunService, 'execute'>;

/** Copiar os arquivos e isolar os composes de uma cópia. */
export type StagePort = Pick<StageService, 'execute'>;

/** As ferramentas dos sandboxes e dos containers, para a bancada dos chats. */
export type ToolboxPort = ToolboxService;

/** A cópia de trabalho de uma tarefa delegada. */
export type WorkplacePort = Pick<WorkplaceService, 'execute'>;

/** As outras pastas do contexto que um turno alcança: as do projeto, ou as worktrees delas na cópia. */
export type ReachPort = Pick<ReachService, 'execute'>;
