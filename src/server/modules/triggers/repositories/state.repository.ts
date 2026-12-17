import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  type TriggerRun,
  type TriggerStateFile,
  triggerStateFileStored,
} from '../../../../shared/schemas/trigger.schema';
import { triggersEvents } from '../../../../shared/contracts/triggers.contract';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** Na pasta privada: o estado dos gatilhos nesta máquina (fora do git). */
const FILE = 'triggers.json';
/** Quantas execuções de cada gatilho ficam guardadas. */
const KEEP = 20;

/**
 * O estado de um gatilho: se ele está ligado nesta máquina (a porta da máquina), o último horário já
 * tratado e as últimas execuções (a mais nova primeiro).
 */
export interface State {
  readonly armed: boolean;
  readonly handled: string;
  readonly runs: readonly TriggerRun[];
}

type Entries = TriggerStateFile['triggers'];

/** A chave de um gatilho no arquivo: o slug e a pasta do projeto. */
function keyOf(project: string, slug: string): string {
  return `${slug}@${project}`;
}

/** A pasta do projeto de uma chave: o trecho depois do primeiro `@` (`null` se não há `@`). */
function projectOf(key: string): string | null {
  const at = key.indexOf('@');
  return at < 0 ? null : key.slice(at + 1);
}

/**
 * `triggers.json` da pasta privada: de cada gatilho desta máquina, se ele está ligado nela, o último
 * horário do cron já tratado (é ele que diz se um horário passou sem disparar) e as últimas
 * execuções. Mexer no horário ou nas execuções mantém o flag de uma entrada que existe; uma entrada
 * nova nasce desligada nesta máquina (só `arm` liga).
 */
export class StateRepository {
  /** Com o transporte, cada mudança é avisada aos clientes (`triggers:changed`). */
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly transport?: TransportProvider,
  ) {}

  /** O estado do gatilho; `null` se esta máquina não tem nada dele (desligado nela). */
  read(project: string, slug: string): Result<State | null, AppError> {
    const entries = this.load();
    return entries.ok ? ok(entries.value[keyOf(project, slug)] ?? null) : entries;
  }

  /**
   * Liga (ou desliga) o gatilho nesta máquina. Sem entrada, ela nasce com `handled` no horário dado
   * (quem chama passa o de agora); com ela, o horário tratado e as execuções ficam.
   */
  arm(project: string, slug: string, on: boolean, now: string): Result<State, AppError> {
    return this.change(project, slug, (state) => ({
      armed: on,
      handled: state?.handled ?? now,
      runs: state?.runs ?? [],
    }));
  }

  /** Marca o horário como tratado (o flag e as execuções ficam). */
  handle(project: string, slug: string, handled: string): Result<State, AppError> {
    return this.change(project, slug, (state) => ({
      armed: state?.armed ?? false,
      handled,
      runs: state?.runs ?? [],
    }));
  }

  /** Guarda uma execução, a mais nova primeiro (o flag e o horário tratado ficam). */
  record(project: string, slug: string, run: TriggerRun): Result<State, AppError> {
    return this.change(project, slug, (state) => ({
      armed: state?.armed ?? false,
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
    const { armed, handled, runs } = current.value;
    return this.change(project, slug, () => ({
      armed,
      handled,
      runs: runs.map((run) => (run.chat === chat ? { ...run, error } : run)),
    }));
  }

  /**
   * Esquece um gatilho (ele foi apagado) ou, sem `slug`, todos os da pasta: as chaves cuja pasta é
   * exatamente `project` (nunca por prefixo: `/a/b` não leva os de `/a/b-2` nem os de `/c/a/b`).
   * Devolve quantos esqueceu; sem nenhum, nada é gravado.
   */
  forget(project: string, slug?: string): Result<number, AppError> {
    const entries = this.load();
    if (!entries.ok) return entries;
    const gone = (key: string): boolean =>
      slug === undefined ? projectOf(key) === project : key === keyOf(project, slug);
    const all = Object.entries(entries.value);
    const kept = all.filter(([key]) => !gone(key));
    const forgotten = all.length - kept.length;
    if (forgotten === 0) return ok(0);
    const saved = this.save(Object.fromEntries(kept));
    if (!saved.ok) return saved;
    this.changed(project);
    return ok(forgotten);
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
    const file = triggerStateFileStored.safeParse(data.value);
    if (!file.success)
      return fail({
        code: 'invalid-trigger-state',
        message: `${FILE}: ${describeIssues(file.error)}`,
      });
    return ok(file.data.triggers);
  }

  private save(triggers: Entries): Result<string, AppError> {
    return this.documents.writeData(FILE, { version: triggerStateFileStored.version, triggers });
  }
}
