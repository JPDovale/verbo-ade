import type { Agent, AgentEval } from '../../../../shared/schemas/agent.schema';
import type { EvalResult } from '../../../../shared/schemas/chat.schema';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { SupervisorProvider } from '../../../shared/providers/supervisor/supervisor.provider';
import type { CheckService } from './check.service';
import type { GroundService } from './ground.service';
import type { Scripted } from './round.service';
import type { DefinitionsPort } from '../../agents/public.port';

/** Quanto tempo um script pode rodar quando o eval não diz (em minutos). */
const DEFAULT_TIMEOUT = 10;
/** O tanto da saída de um eval que fica: o fim, onde costumam estar as falhas. */
const OUTPUT_MAX = 8 * 1024;

/**
 * Onde os evals rodam: a pasta em que o agente trabalha, o projeto dele (sem ele, a configuração) e a
 * branch base do código (sem o `origin/`; `null` sem uma), que os scripts recebem em `VERBO_BASE`.
 */
export interface Place {
  readonly cwd: string;
  readonly project: string | undefined;
  readonly base: string | null;
  /** A branch da tarefa, quando ela tem uma cópia de trabalho: os evals só valem nela. */
  readonly branch?: string;
}

/** O fim da saída, com a marca do corte. */
function tailOf(text: string): string {
  return text.length <= OUTPUT_MAX ? text : `…${text.slice(-OUTPUT_MAX)}`;
}

/** Por que um script não terminou sozinho: passou do tempo, ou um sinal o matou (`null`: terminou). */
function whyStopped(expired: boolean, code: number | null, minutes: number): string | null {
  if (expired) return `Passou de ${String(minutes)} min e foi parado.`;
  return code === null ? 'Terminou por um sinal.' : null;
}

/** Um eval que nem rodou, com o motivo. */
function unrun(check: AgentEval, error: string): EvalResult {
  return { name: check.name, passed: false, code: null, output: '', error };
}

/**
 * Roda os evals de um agente, na ordem em que ele os declara: cada script da pasta `evals/` dele, um
 * depois do outro, na pasta em que ele trabalha (pelo shebang, ou pelo interpretador padrão; sem as credenciais do
 * servidor; com a base do código em `VERBO_BASE` e, numa branch com aprovações da pessoa, o arquivo
 * delas em `VERBO_APPROVALS`; parado se passar do tempo); depois as baterias, juntas, na fila de testes do projeto,
 * com a foto da pasta como está (o que ainda não foi commitado também), cada uma com a execução em
 * que rodou. A rodada inteira fica gravada como uma execução da fila (os scripts dentro da execução
 * das baterias, ou numa só deles), e todo eval diz qual. Todos rodam, para uma falha
 * aparecer junto com as outras; nada lança: o que não roda é uma falha, com o motivo. Com a cópia da
 * tarefa fora da branch dela, nenhum roda: o agente volta à branch e termina de novo.
 */
export class EvalsService {
  constructor(
    private readonly definitions: DefinitionsPort,
    private readonly supervisor: SupervisorProvider,
    private readonly suites: CheckService,
    private readonly ground: GroundService,
  ) {}

  async execute(agent: Agent, place: Place, requester: string): Promise<EvalResult[]> {
    const checks = agent.evals ?? [];
    const env = await this.ground.execute(place);
    if (!env.ok) return checks.map((check) => unrun(check, env.error.message));
    const results = new Map<string, EvalResult>();
    const ran: Scripted[] = [];
    for (const check of checks.filter((candidate) => candidate.script !== undefined)) {
      const { result, scripted } = await this.script(agent, check, place, env.value);
      results.set(check.name, result);
      if (scripted !== undefined) ran.push(scripted);
    }
    const batteries = checks.filter((candidate) => candidate.suite !== undefined);
    if (batteries.length > 0 || ran.length > 0)
      for (const result of await this.batteries(batteries, results, {
        source: place.cwd,
        base: place.base,
        requester,
        agent: agent.slug,
        scripts: ran,
      }))
        results.set(result.name, result);
    return checks.map((check) => results.get(check.name) ?? unrun(check, 'O eval não rodou.'));
  }

  /**
   * Roda um script do agente até o fim (ou até passar do tempo dele): o resultado e, se ele chegou a
   * rodar, como gravá-lo na execução da rodada.
   */
  private async script(
    agent: Agent,
    check: AgentEval,
    place: Place,
    env: Readonly<Record<string, string>>,
  ): Promise<{ readonly result: EvalResult; readonly scripted?: Scripted }> {
    const file = (check.script ?? '').slice('evals/'.length);
    const script = this.definitions.script(agent.slug, file, place.project);
    if (!script.ok)
      return {
        result: unrun(
          check,
          `O script ${check.script ?? ''} não foi lido: ${script.error.message}`,
        ),
      };
    const minutes = check.timeout ?? DEFAULT_TIMEOUT;
    const spawned = this.supervisor.script(script.value.path, place.cwd, env, minutes * 60);
    if (!spawned.ok) return { result: unrun(check, spawned.error.message) };
    let output = '';
    spawned.value.onOutput((text) => {
      output = `${output}${text}`.slice(-OUTPUT_MAX * 2);
    });
    const code = await spawned.value.exit;
    const expired = spawned.value.expired();
    const result = {
      name: check.name,
      passed: !expired && code === 0,
      code: expired ? null : code,
      output: tailOf(output),
      error: whyStopped(expired, code, minutes),
    };
    return { result, scripted: { ...result, command: check.script ?? '', expired } };
  }

  /**
   * As baterias dos evals, numa execução só da fila de testes, com os scripts que já rodaram gravados
   * nela (só com scripts, a execução é deles): o resultado de cada bateria, e o de cada script com a
   * execução em que ficou.
   */
  private async batteries(
    checks: readonly AgentEval[],
    scripted: ReadonlyMap<string, EvalResult>,
    round: {
      readonly source: string;
      readonly base: string | null;
      readonly requester: string;
      readonly agent: string;
      readonly scripts: readonly Scripted[];
    },
  ): Promise<EvalResult[]> {
    const suites = checks.map((check) => check.suite ?? '');
    const run = await this.suites.execute({ ...round, suites });
    if (!run.ok) return checks.map((check) => unrun(check, run.error.message));
    const where = { run: { id: run.value.id, project: run.value.project } };
    const scripts = round.scripts.flatMap((one) => {
      const result = scripted.get(one.name);
      return result === undefined ? [] : [{ ...result, ...where }];
    });
    return [...scripts, ...checks.map((check) => this.battery(check, run.value, where))];
  }

  /** O resultado de uma bateria na execução (ou por que ela não rodou). */
  private battery(check: AgentEval, run: TestRun, where: Pick<EvalResult, 'run'>): EvalResult {
    const result = run.results.find((candidate) => candidate.suite === check.suite);
    if (result === undefined)
      return {
        ...unrun(check, run.error ?? `A bateria ${check.suite ?? ''} não rodou (${run.status}).`),
        ...where,
      };
    return {
      name: check.name,
      passed: result.status === 'passed',
      code: result.code,
      output: tailOf(result.tail),
      error: result.status === 'timeout' ? 'Passou do limite da bateria e foi parada.' : null,
      ...where,
    };
  }
}
