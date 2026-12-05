import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  triggerStateFileSchema,
  type TriggerRun,
  type TriggerStateFile,
} from '../../../../shared/schemas/trigger.schema';
import { triggersEvents } from '../../../../shared/contracts/triggers.contract';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** Na pasta privada: o estado dos gatilhos nesta máquina (fora do git). */
const FILE = 'triggers.json';
/** Quantas execuções de cada gatilho ficam guardadas. */
const KEEP = 20;

/** O estado de um gatilho: o último horário já tratado e as últimas execuções (a mais nova primeiro). */
export interface State {
  readonly handled: string;
  readonly runs: readonly TriggerRun[];
}

type Entries = TriggerStateFile['triggers'];

/** A chave de um gatilho no arquivo: o slug e a pasta do projeto. */
function keyOf(project: string, slug: string): string {
  return `${slug}@${project}`;
}

/**
 * `triggers.json` da pasta privada: de cada gatilho desta máquina, o último horário do cron já
 * tratado (é ele que diz se um horário passou sem disparar) e as últimas execuções.
 */
export class StateRepository {
  /** Com o transporte, cada mudança é avisada aos clientes (`triggers:changed`). */
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly transport?: TransportProvider,
  ) {}

  /** O estado do gatilho; `null` se ele nunca foi ligado nesta máquina. */
  read(project: string, slug: string): Result<State | null, AppError> {
    const entries = this.load();
    return entries.ok ? ok(entries.value[keyOf(project, slug)] ?? null) : entries;
  }

  /** Marca o horário como tratado (as execuções ficam). */
  handle(project: string, slug: string, handled: string): Result<State, AppError> {
    return this.change(project, slug, (state) => ({ handled, runs: state?.runs ?? [] }));
  }

  /** Guarda uma execução, a mais nova primeiro (o horário tratado fica). */
  record(project: string, slug: string, run: TriggerRun): Result<State, AppError> {
    return this.change(project, slug, (state) => ({
      handled: state?.handled ?? run.scheduled,
      runs: [run, ...(state?.runs ?? [])].slice(0, KEEP),
    }));
  }

  /** Anota que a execução do chat falhou ao começar (um gatilho já esquecido fica como está: `null`). */
  fault(
    project: string,
    slug: string,
    chat: string,
    error: string,
  ): Result<State | null, AppError> {
    const current = this.read(project, slug);
    if (!current.ok || current.value === null) return current;
    const { handled, runs } = current.value;
    return this.change(project, slug, () => ({
      handled,
      runs: runs.map((run) => (run.chat === chat ? { ...run, error } : run)),
    }));
  }

  /** Esquece o gatilho (ele foi apagado). */
  forget(project: string, slug: string): Result<true, AppError> {
    const entries = this.load();
    if (!entries.ok) return entries;
    const key = keyOf(project, slug);
    const kept = Object.fromEntries(Object.entries(entries.value).filter(([at]) => at !== key));
    const saved = this.save(kept);
    if (!saved.ok) return saved;
    this.changed(project);
    return ok(true);
  }

  private change(
    project: string,
    slug: string,
    next: (state: State | undefined) => State,
  ): Result<State, AppError> {
    const entries = this.load();
    if (!entries.ok) return entries;
    const key = keyOf(project, slug);
    const state = next(entries.value[key]);
    const saved = this.save({ ...entries.value, [key]: { ...state, runs: [...state.runs] } });
    if (!saved.ok) return saved;
    this.changed(project);
    return ok(state);
  }

  private changed(project: string): void {
    this.transport?.publish(triggersEvents.changed, { project }, project);
  }

  private load(): Result<Entries, AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return data.error.code === 'not-found' ? ok({}) : data;
    const file = triggerStateFileSchema.safeParse(data.value);
    if (!file.success)
      return fail({
        code: 'invalid-trigger-state',
        message: `${FILE}: ${describeIssues(file.error)}`,
      });
    return ok(file.data.triggers);
  }

  private save(triggers: Entries): Result<string, AppError> {
    return this.documents.writeData(FILE, { version: 1, triggers });
  }
}
