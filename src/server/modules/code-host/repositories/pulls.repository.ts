import type { ChatPull } from '../../../../shared/schemas/pull.schema';
import type { PullChanges } from '../../../shared/providers/code-host/code-host.provider';

/** Por quanto tempo uma branch pedida segue de interesse, e de quanto em quanto o detector olha. */
const INTEREST_MS = 3 * 60_000;
const DETECT_MS = 3 * 60_000;
/** Os prazos de um PR aberto com checks pendentes, enquanto nada muda (volta ao primeiro quando muda). */
const PENDING_MS = [2 * 60_000, 4 * 60_000, 8 * 60_000, 10 * 60_000] as const;
/** O prazo máximo de um PR aberto sem pendentes: um check refeito fora do app o detector não vê. */
const OPEN_MS = 30 * 60_000;
/** Sem o detector, o prazo de um PR aberto sem pendentes e o de uma branch sem PR. */
const BLIND_MS = 15 * 60_000;
/** Depois de uma falha, quanto a resposta anterior vale até a próxima tentativa. */
const RETRY_MS = 2 * 60_000;
/** Junto de um lote vão as branches que venceriam até a próxima amostra da interface. */
const AHEAD_MS = 60_000;

/** Um commit novo na ponta do PR (os checks dele podem nem ter aparecido). */
function committed(before: ChatPull | null | undefined, after: ChatPull | null): boolean {
  if (before === undefined || before === null || after === null) return false;
  return before.details.commits !== after.details.commits;
}

/** Os checks do PR apareceram e nenhum roda mais. */
function settled(pull: ChatPull | null): boolean {
  const checks = pull?.details.checks;
  if (checks === undefined) return false;
  return checks.passed + checks.failed + checks.skipped > 0 && checks.pending === 0;
}

/** O que se sabe do PR de uma branch. */
interface Known {
  /** Quando a branch foi pedida por último. */
  asked: number;
  /** A última resposta (`undefined`: nenhuma ainda) e quando ela veio. */
  pull: ChatPull | null | undefined;
  answered: number;
  /** Quantas respostas iguais seguidas (anda nos prazos dos pendentes). */
  same: number;
  /** Depois de um evento do app ou de um commit novo: como pendente nos primeiros prazos (os checks podem nem ter aparecido). */
  fresh: boolean;
  /** Vence já, uma vez: um evento do app ou uma mudança que o detector viu. */
  forced: boolean;
  /** Depois de uma falha, a próxima tentativa (`undefined`: sem falha). */
  retry: number | undefined;
  /** A marca do detector da última resposta (`null`: ela não estava na lista dele). */
  stamp: string | null;
  /** O evento do app que forçou a próxima consulta (ela marca a branch como recém-mudada). */
  event: boolean;
}

/** O que se sabe dos PRs de um repositório: as branches, o detector e a consulta em andamento. */
interface Watched {
  readonly branches: Map<string, Known>;
  /** Quando o detector olhou por último, se ele serviu e as marcas que ele viu. */
  detected: number;
  detecting: boolean;
  stamps: ReadonlyMap<string, string>;
  running: Promise<void> | undefined;
}

/**
 * O estado dos PRs das branches dos chats, por repositório, só na memória: as branches de interesse
 * (pedidas nos últimos 3 minutos), a última resposta de cada uma e o próximo vencimento pelo estado
 * dela, o detector de mudanças e a consulta em andamento. Merged ou fechado não vence mais; aberto
 * com checks pendentes vence em 2, 4, 8 e 10 minutos enquanto nada muda; aberto sem pendentes, em 30
 * minutos; sem PR, só pelo detector (sem ele, aberto sem pendentes e sem PR vencem em 15 minutos).
 */
export class PullsRepository {
  private readonly repositories = new Map<string, Watched>();

  /** Anota o pedido da branch (ela vira de interesse) e devolve a última resposta. */
  ask(repository: string, branch: string, now: number): ChatPull | null | undefined {
    const known = this.knownOf(repository, branch);
    known.asked = now;
    return known.pull;
  }

  /** A última resposta da branch (`undefined`: nenhuma ainda). */
  answer(repository: string, branch: string): ChatPull | null | undefined {
    return this.repositories.get(repository)?.branches.get(branch)?.pull;
  }

  /** Se o pedido da branch precisa de uma consulta: ela venceu, ou o detector do repositório. */
  needs(repository: string, branch: string, now: number): boolean {
    const known = this.repositories.get(repository)?.branches.get(branch);
    const due = known === undefined || this.dueOf(repository, known) <= now;
    return due || this.stale(repository, now);
  }

  /** Se o detector do repositório tem de olhar de novo. */
  stale(repository: string, now: number): boolean {
    return now - this.repositoryOf(repository).detected >= DETECT_MS;
  }

  /**
   * As branches de interesse que venceram, mais as que venceriam até a próxima amostra (vão juntas
   * no mesmo lote); nenhuma, se nada venceu.
   */
  due(repository: string, now: number): string[] {
    const interested = [...this.repositoryOf(repository).branches].filter(
      ([, known]) => now - known.asked < INTEREST_MS,
    );
    const dues = interested.map(([branch, known]) => ({
      branch,
      at: this.dueOf(repository, known),
    }));
    if (!dues.some(({ at }) => at <= now)) return [];
    return dues.filter(({ at }) => at <= now + AHEAD_MS).map(({ branch }) => branch);
  }

  /** Guarda a resposta da branch e anda nos prazos dela. */
  answered(repository: string, branch: string, pull: ChatPull | null, now: number): void {
    const known = this.knownOf(repository, branch);
    const changed = JSON.stringify(known.pull) !== JSON.stringify(pull);
    const fresh = known.event || committed(known.pull, pull);
    Object.assign(known, {
      pull,
      answered: now,
      same: changed || fresh ? 0 : known.same + 1,
      fresh: known.fresh || fresh,
      forced: false,
      event: false,
      retry: undefined,
      stamp: this.repositoryOf(repository).stamps.get(branch) ?? null,
    });
    if (settled(pull) || known.same >= PENDING_MS.length) known.fresh = false;
  }

  /** Uma consulta da branch falhou: a resposta anterior fica, e a próxima tentativa é daqui a 2 minutos. */
  failed(repository: string, branch: string, now: number): void {
    const known = this.knownOf(repository, branch);
    known.forced = false;
    known.retry = now + RETRY_MS;
  }

  /**
   * O que o detector viu (`null`: ele não serviu desta vez): as branches cujo PR é novo ou mudou
   * vencem já; as que não estão na lista não mudaram.
   */
  detected(repository: string, changes: PullChanges | null, now: number): void {
    const known = this.repositoryOf(repository);
    known.detected = now;
    known.detecting = changes !== null;
    if (changes === null) return;
    known.stamps = changes.stamps;
    for (const [branch, one] of known.branches) {
      const stamp = changes.stamps.get(branch);
      if (stamp === undefined || one.pull === undefined || stamp === one.stamp) continue;
      one.stamp = stamp;
      one.forced = true;
    }
  }

  /** Um evento do app na branch (abrir, push, revisar, merge): ela vence já, uma vez. */
  forget(repository: string, branch: string): void {
    const known = this.knownOf(repository, branch);
    known.forced = true;
    known.event = true;
    known.retry = undefined;
  }

  /** A consulta em andamento no repositório (nenhuma: `undefined`). */
  running(repository: string): Promise<void> | undefined {
    return this.repositories.get(repository)?.running;
  }

  /** Guarda a consulta em andamento no repositório, até ela terminar. */
  run(repository: string, consulting: Promise<void>): Promise<void> {
    const known = this.repositoryOf(repository);
    const done = consulting.finally(() => {
      if (known.running === done) known.running = undefined;
    });
    known.running = done;
    return done;
  }

  /** Quando a branch vence, pelo estado do PR dela. */
  private dueOf(repository: string, known: Known): number {
    if (known.retry !== undefined) return known.retry;
    if (known.forced || known.pull === undefined) return Number.NEGATIVE_INFINITY;
    const { pull, answered } = known;
    const detecting = this.repositoryOf(repository).detecting;
    if (pull === null) return detecting ? Number.POSITIVE_INFINITY : answered + BLIND_MS;
    if (pull.details.state !== 'open') return Number.POSITIVE_INFINITY;
    return answered + this.waitOf(known, pull, detecting);
  }

  /** Quanto um PR aberto espera depois da resposta: pendente (ou recém-mudado), ou sem pendentes. */
  private waitOf(known: Known, pull: ChatPull, detecting: boolean): number {
    const step = PENDING_MS[Math.min(known.same, PENDING_MS.length - 1)] ?? RETRY_MS;
    if (pull.details.checks.pending > 0 || known.fresh) return step;
    return detecting ? OPEN_MS : BLIND_MS;
  }

  private repositoryOf(repository: string): Watched {
    const known = this.repositories.get(repository);
    if (known !== undefined) return known;
    const created: Watched = {
      branches: new Map(),
      detected: Number.NEGATIVE_INFINITY,
      detecting: false,
      stamps: new Map(),
      running: undefined,
    };
    this.repositories.set(repository, created);
    return created;
  }

  private knownOf(repository: string, branch: string): Known {
    const { branches } = this.repositoryOf(repository);
    const known = branches.get(branch);
    if (known !== undefined) return known;
    const created: Known = {
      asked: Number.NEGATIVE_INFINITY,
      pull: undefined,
      answered: Number.NEGATIVE_INFINITY,
      same: 0,
      fresh: false,
      forced: false,
      retry: undefined,
      stamp: null,
      event: false,
    };
    branches.set(branch, created);
    return created;
  }
}
