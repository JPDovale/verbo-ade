import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { DEFAULT_ATTEMPTS, type Agent } from '../../../../shared/schemas/agent.schema';
import type { Chat, EvalResult } from '../../../../shared/schemas/chat.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import type { EvalsService } from '../../agents/services/evals.service';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { Launch, Reply } from '../../../../shared/schemas/chat.schema';

/** O fim da saída de um eval que vai para a mensagem: as últimas linhas. */
const OUTPUT_LINES = 60;

/** As últimas linhas de um texto. */
function lastLines(text: string, count: number): string {
  return text.replace(/\n+$/, '').split('\n').slice(-count).join('\n');
}

/** Como um eval falhou, numa frase. */
function failureOf(result: EvalResult): string {
  if (result.error !== null) return result.error;
  return `saiu com o código ${String(result.code)}`;
}

/** Os evals que falharam, cada um com o motivo e o fim da saída. */
function failures(results: readonly EvalResult[]): string[] {
  return results
    .filter((result) => !result.passed)
    .map((result) => {
      const why = failureOf(result).replace(/\.$/, '');
      const output = result.output.trim();
      if (output === '') return `${result.name}: ${why}.`;
      return `${result.name}: ${why}:\n\n\`\`\`\n${lastLines(output, OUTPUT_LINES)}\n\`\`\``;
    });
}

/** Os que passaram, numa linha (nenhum, nada). */
function passes(results: readonly EvalResult[]): string[] {
  const passed = results.filter((result) => result.passed).map((result) => result.name);
  return passed.length === 0 ? [] : [`Passaram: ${passed.join(', ')}.`];
}

/** A mensagem que manda o agente de volta ao trabalho depois de evals que falharam. */
function retryMessage(results: readonly EvalResult[], round: number, of: number): string {
  return [
    `Os evals falharam (rodada ${String(round)} de ${String(of)}). Corrija o que for preciso e termine de novo: eles rodam outra vez quando você terminar.`,
    ...failures(results),
    ...passes(results),
  ].join('\n\n');
}

/** A resposta do agente com o que os evals disseram no fim. */
function reported(text: string, report: string): string {
  return text.trim() === '' ? report : `${text.trim()}\n\n${report}`;
}

/** O que os evals disseram quando passaram. */
function passedReport(round: number, of: number): string {
  return round === 1
    ? 'Os evals passaram.'
    : `Os evals passaram na rodada ${String(round)} de ${String(of)}.`;
}

/** O que os evals disseram quando as rodadas acabaram com falha. */
function failedReport(results: readonly EvalResult[], of: number): string {
  const head =
    of === 1 ? 'Os evals falharam.' : `Os evals falharam nas ${String(of)} rodadas de trabalho.`;
  return [head, ...failures(results), ...passes(results)].join('\n\n');
}

/**
 * Como a tarefa termina depois de uma rodada: bem, com os evals passando; mal, nas rodadas acabadas;
 * ou `null`, quando o agente ainda tem rodadas para corrigir.
 */
function verdictOf(
  text: string,
  results: readonly EvalResult[],
  round: number,
  of: number,
): Reply | null {
  if (results.every((result) => result.passed))
    return { ok: true, text: reported(text, passedReport(round, of)) };
  if (round >= of) return { ok: false, text: reported(text, failedReport(results, of)) };
  return null;
}

/** Uma tarefa com evals: o chat, o agente e a pasta em que ele trabalha. */
interface Judged {
  readonly chat: Chat;
  readonly agent: Agent;
  readonly cwd: string;
}

/**
 * As rodadas de trabalho de um agente com evals. Quando o turno de uma tarefa termina bem, os evals
 * do agente rodam na pasta em que ele trabalha (e ficam no histórico do chat); se algum falha, o
 * agente recebe a saída para corrigir e trabalha de novo, até as rodadas dele (`attempts`) acabarem.
 * A resposta que volta a quem delegou é a última do agente, com o que os evals disseram; ela só conta
 * como bem-sucedida quando eles passam. Um agente sem evals, um chat fora de um projeto ou um turno
 * que falhou voltam como estão.
 */
export class RoundsService {
  constructor(
    private readonly definitions: DefinitionsRepository,
    private readonly evals: EvalsService,
    private readonly transcripts: TranscriptsRepository,
    private readonly clock: ClockProvider,
  ) {}

  async execute(
    id: string,
    first: Promise<Result<Reply, AppError>>,
    launch: Launch,
    observer?: {
      readonly next: number;
      readonly evaluated: (results: readonly EvalResult[]) => void;
    },
  ): Promise<Result<Reply, AppError>> {
    const initial = await first;
    if (!initial.ok || !initial.value.ok) return initial;
    const judged = this.judgedOf(id);
    if (judged === null) return initial;
    return this.judge(judged, initial.value, launch, observer);
  }

  private async judge(
    judged: Judged,
    first: Reply,
    launch: Launch,
    observer: Parameters<RoundsService['execute']>[3],
  ): Promise<Result<Reply, AppError>> {
    let reply = first;
    const of = judged.agent.attempts ?? DEFAULT_ATTEMPTS;
    for (let round = observer?.next ?? 1; ; round += 1) {
      const results = await this.round(judged, round, of);
      observer?.evaluated(results);
      const verdict = verdictOf(reply.text, results, round, of);
      if (verdict !== null) return ok(verdict);
      const begun = await launch(judged.chat.id, retryMessage(results, round, of));
      if (!begun.ok) return fail(begun.error);
      const next = await begun.value;
      if (!next.ok || !next.value.ok) return next;
      reply = next.value;
    }
  }

  /** O chat, o agente e a pasta, se a tarefa tem evals e trabalha num projeto (`null`: não roda). */
  private judgedOf(id: string): Judged | null {
    const chat = this.transcripts.read(id);
    if (!chat.ok || chat.value.subject?.kind !== 'agent') return null;
    const cwd = chat.value.worktree?.path ?? chat.value.project;
    if (cwd === undefined) return null;
    const agent = this.definitions.read(chat.value.subject.slug, chat.value.project);
    if (!agent.ok || (agent.value.evals ?? []).length === 0) return null;
    return { chat: chat.value, agent: agent.value, cwd };
  }

  /** Uma rodada dos evals, anotada no histórico do chat. */
  private async round(judged: Judged, round: number, of: number): Promise<EvalResult[]> {
    const { agent, cwd } = judged;
    // Lido de novo: a branch da tarefa pode ter sido renomeada num turno.
    const read = this.transcripts.read(judged.chat.id);
    const chat = read.ok ? read.value : judged.chat;
    const base = chat.worktree?.from.replace(/^origin\//, '') ?? null;
    const branch = chat.worktree === undefined ? {} : { branch: chat.worktree.branch };
    const place = { cwd, project: chat.project, base, ...branch };
    const results = await this.evals.execute(agent, place, chat.id);
    const now = this.clock.now();
    if (now.ok)
      this.transcripts.append(chat.id, { type: 'evals', at: now.value, round, of, results });
    return results;
  }
}
