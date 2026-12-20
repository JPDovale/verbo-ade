import type { Job } from '../../shared/kernel/job';
import { ok } from '../../shared/kernel/result';
import { CancelHandler } from '../modules/tests/handlers/cancel.handler';
import { ListHandler } from '../modules/tests/handlers/list.handler';
import { LogHandler } from '../modules/tests/handlers/log.handler';
import { OccupancyHandler } from '../modules/tests/handlers/occupancy.handler';
import { QueueHandler } from '../modules/tests/handlers/queue.handler';
import { QueueService } from '../modules/tests/services/queue.service';
import { RunHandler } from '../modules/tests/handlers/run.handler';
import { QueueRepository } from '../modules/tests/repositories/queue.repository';
import { AdmitService } from '../modules/tests/services/admit.service';
import { BatteryService } from '../modules/tests/services/battery.service';
import { CancelService } from '../modules/tests/services/cancel.service';
import { CheckService } from '../modules/tests/services/check.service';
import { EnqueueService } from '../modules/tests/services/enqueue.service';
import { RoundService } from '../modules/tests/services/round.service';
import { EvalsService } from '../modules/tests/services/evals.service';
import { ExecuteService } from '../modules/tests/services/execute.service';
import { FinishService } from '../modules/tests/services/finish.service';
import { FollowService } from '../modules/tests/services/follow.service';
import { GroundService } from '../modules/tests/services/ground.service';
import { HaltService } from '../modules/tests/services/halt.service';
import { LineageService } from '../modules/tests/services/lineage.service';
import { ListService } from '../modules/tests/services/list.service';
import { LocateService } from '../modules/tests/services/locate.service';
import { LogService } from '../modules/tests/services/log.service';
import { OccupancyService } from '../modules/tests/services/occupancy.service';
import { PrimeService } from '../modules/tests/services/prime.service';
import { ProvisionService } from '../modules/tests/services/provision.service';
import { PumpService } from '../modules/tests/services/pump.service';
import { RecallService } from '../modules/tests/services/recall.service';
import { RecoverService } from '../modules/tests/services/recover.service';
import { RememberService } from '../modules/tests/services/remember.service';
import { RequestService } from '../modules/tests/services/request.service';
import { ScopeService } from '../modules/tests/services/scope.service';
import { SlotService } from '../modules/tests/services/slot.service';
import { StepService } from '../modules/tests/services/step.service';
import { SuiteService } from '../modules/tests/services/suite.service';
import { TestToolsService } from '../modules/tests/services/test-tools.service';
import { WaitService } from '../modules/tests/services/wait.service';
import type { Agents } from './agents';
import type { Approvals } from './approvals';
import type { Assembled, Base } from './base';
import type { Machine } from './machine';
import type { Projects } from './projects';
import type { Sandboxes } from './sandboxes';

/** O que a fila de testes expõe aos chats: as ferramentas dos testes e os evals das rodadas. */
export interface Tests {
  readonly tools: TestToolsService;
  readonly evals: EvalsService;
}

/** O que a fila de testes usa dos outros módulos. */
interface Needs {
  readonly machine: Machine;
  readonly definitions: Agents['definitions'];
  readonly expose: Approvals['expose'];
  readonly manifests: Projects['manifests'];
}

/**
 * Ao subir, as execuções que rodavam voltam para a fila (ou são canceladas); ao sair, o que roda é
 * parado e volta para a fila quando o servidor subir de novo.
 */
function testsJob(recover: RecoverService, halt: HaltService): Job {
  return {
    name: 'tests',
    start: async () => {
      const recovered = await recover.execute();
      if (!recovered.ok) return recovered;
      const { requeued, cancelled } = recovered.value;
      const said = `${String(requeued.length)} execução(ões) de volta à fila, ${String(cancelled.length)} cancelada(s)`;
      return ok(said);
    },
    stop: async () => {
      const halted = await halt.execute();
      return ok(`${String(halted.length)} execução(ões) de testes interrompida(s)`);
    },
  };
}

/** A bateria de uma execução: a vaga, a subida da foto nela e cada suíte, com o cache. */
function batteries(base: Base, sandboxes: Sandboxes, queue: QueueRepository, needs: Needs) {
  const { git, clock } = base;
  const { records, runs, recipes, supervisor } = sandboxes;
  const prime = new PrimeService(git, records, sandboxes.run);
  const provision = new ProvisionService(sandboxes.prepare, sandboxes.stage, prime, recipes);
  const finish = new FinishService(queue, git, clock, runs);
  const suite = new SuiteService(runs, supervisor, clock, base.transport);
  const recall = new RecallService(queue);
  const step = new StepService(suite, queue, recall, new RememberService(queue));
  const battery = new BatteryService(step, queue, sandboxes.docker, needs.expose);
  const slots = new SlotService(git, sandboxes.copies, records, clock);
  const execute = new ExecuteService(slots, provision, battery, finish);
  const pump = new PumpService(queue, recipes, execute, clock);
  const request = new RequestService(
    new EnqueueService(git, new ScopeService(recipes), new AdmitService(git, queue, recall), clock),
    pump,
    queue,
    new LineageService(records, needs.manifests, git),
  );
  return { finish, pump, request };
}

/**
 * A fila de testes: cada pedido testa a foto do código de uma pasta numa vaga do projeto (uma
 * worktree reaproveitada, registrada como os sandboxes, com o mesmo isolamento), até `parallel` ao
 * mesmo tempo (e, com o limite de testes da máquina, até ele, somando todos os projetos). Os agentes
 * pedem pelas ferramentas `run_tests` e `test_run`. A fila fica na pasta de configuração
 * (`tests/<id>/`), como os chats: ela se recupera ao subir. O limite da máquina é relido cada vez
 * que a fila anda; quando a interface o grava, a fila anda na hora.
 */
export function tests(base: Base, sandboxes: Sandboxes, needs: Needs): Assembled<Tests> {
  const { records, runs, recipes } = sandboxes;
  const queue = new QueueRepository(base.configFiles, base.transport);
  const { finish, pump, request } = batteries(base, sandboxes, queue, needs);
  const { limits } = needs.machine;
  queue.readMachine(() => limits.limit('tests'));
  limits.watch(() => {
    pump.execute();
  });
  const locate = new LocateService(records);
  const cancel = new CancelService(queue, runs, locate, finish);
  const board = new ListService(queue, recipes);
  const recover = new RecoverService(queue, records, sandboxes.docker, pump);
  const wait = new WaitService(queue);
  const follow = new FollowService(wait, cancel, queue);
  return {
    handlers: [
      new ListHandler(board),
      new RunHandler(request),
      new CancelHandler(cancel),
      new LogHandler(new LogService(queue, runs, locate)),
      new QueueHandler(new QueueService(queue)),
      new OccupancyHandler(new OccupancyService(queue)),
    ],
    jobs: [testsJob(recover, new HaltService(queue, runs, locate))],
    exports: {
      tools: new TestToolsService(request, follow, board, base.git),
      evals: new EvalsService(
        needs.definitions,
        sandboxes.supervisor,
        new CheckService(request, wait, new RoundService(queue, base.git, base.clock)),
        new GroundService(sandboxes.guard, needs.expose),
      ),
    },
  };
}
