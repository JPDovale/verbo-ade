import type { Agent, AgentEval } from '../../../../shared/schemas/agent.schema';
import type { EvalResult } from '../../../../shared/schemas/chat.schema';
import type { SupervisorProvider } from '../../../shared/providers/supervisor/supervisor.provider';
import type { GuardService } from '../../sandboxes/services/guard.service';
import type { CheckService } from '../../tests/services/check.service';
import type { DefinitionsRepository, Script } from '../repositories/definitions.repository';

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

/** Um caminho entre aspas simples, para a linha do shell. */
function quoted(path: string): string {
  return `'${path.replaceAll("'", String.raw`'\''`)}'`;
}

/** A linha que roda o script: pelo interpretador do shebang dele, senão pelo `sh`. */
function commandOf(script: Script): string {
  const [first = ''] = script.text.split('\n');
  const interpreter = first.startsWith('#!') ? first.slice(2).trim() : 'sh';
  return `${interpreter || 'sh'} ${quoted(script.path)}`;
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
 * depois do outro, na pasta em que ele trabalha (pelo shebang, ou pelo `sh`; sem as credenciais do
 * servidor; com a base do código em `VERBO_BASE`; parado se passar do tempo); depois as baterias, juntas, na fila de testes do projeto,
 * com a foto da pasta como está (o que ainda não foi commitado também). Todos rodam, para uma falha
 * aparecer junto com as outras; nada lança: o que não roda é uma falha, com o motivo. Com a cópia da
 * tarefa fora da branch dela, nenhum roda: o agente volta à branch e termina de novo.
 */
export class EvalsService {
  constructor(
    private readonly definitions: DefinitionsRepository,
    private readonly supervisor: SupervisorProvider,
    private readonly suites: CheckService,
    private readonly guard: GuardService,
  ) {}

  async execute(agent: Agent, place: Place, requester: string): Promise<EvalResult[]> {
    const checks = agent.evals ?? [];
    if (place.branch !== undefined) {
      const guarded = this.guard.execute(place.cwd, place.branch);
      if (!guarded.ok) return checks.map((check) => unrun(check, guarded.error.message));
    }
    const results = new Map<string, EvalResult>();
    for (const check of checks.filter((candidate) => candidate.script !== undefined))
      results.set(check.name, await this.script(agent, check, place));
    const batteries = checks.filter((candidate) => candidate.suite !== undefined);
    if (batteries.length > 0)
      for (const result of await this.batteries(batteries, place.cwd, {
        requester,
        agent: agent.slug,
      }))
        results.set(result.name, result);
    return checks.map((check) => results.get(check.name) ?? unrun(check, 'O eval não rodou.'));
  }

  /** Roda um script do agente até o fim (ou até passar do tempo dele). */
  private async script(agent: Agent, check: AgentEval, place: Place): Promise<EvalResult> {
    const file = (check.script ?? '').slice('evals/'.length);
    const script = this.definitions.script(agent.slug, file, place.project);
    if (!script.ok)
      return unrun(check, `O script ${check.script ?? ''} não foi lido: ${script.error.message}`);
    const minutes = check.timeout ?? DEFAULT_TIMEOUT;
    const env = place.base === null ? {} : { VERBO_BASE: place.base };
    const spawned = this.supervisor.spawn(commandOf(script.value), place.cwd, env, minutes * 60);
    if (!spawned.ok) return unrun(check, spawned.error.message);
    let output = '';
    spawned.value.onOutput((text) => {
      output = `${output}${text}`.slice(-OUTPUT_MAX * 2);
    });
    const code = await spawned.value.exit;
    const expired = spawned.value.expired();
    return {
      name: check.name,
      passed: !expired && code === 0,
      code: expired ? null : code,
      output: tailOf(output),
      error: whyStopped(expired, code, minutes),
    };
  }

  /** As baterias dos evals, numa execução só da fila de testes: o resultado de cada uma. */
  private async batteries(
    checks: readonly AgentEval[],
    source: string,
    by: { readonly requester: string; readonly agent: string },
  ): Promise<EvalResult[]> {
    const suites = checks.map((check) => check.suite ?? '');
    const run = await this.suites.execute({ source, suites, ...by });
    if (!run.ok) return checks.map((check) => unrun(check, run.error.message));
    return checks.map((check) => {
      const result = run.value.results.find((candidate) => candidate.suite === check.suite);
      if (result === undefined)
        return unrun(
          check,
          run.value.error ?? `A bateria ${check.suite ?? ''} não rodou (${run.value.status}).`,
        );
      return {
        name: check.name,
        passed: result.status === 'passed',
        code: result.code,
        output: tailOf(result.tail),
        error: result.status === 'timeout' ? 'Passou do limite da bateria e foi parada.' : null,
      };
    });
  }
}
