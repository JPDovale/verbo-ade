import type { z } from 'zod';
import { chatsContract, chatsEvents } from '../../../../shared/contracts/chats.contract';
import { hostEvents } from '../../../../shared/contracts/host.contract';
import { projectsContract } from '../../../../shared/contracts/projects.contract';
import { remotesEvents, type remotesContract } from '../../../../shared/contracts/remotes.contract';
import {
  sandboxesContract,
  sandboxesEvents,
} from '../../../../shared/contracts/sandboxes.contract';
import { background } from '../../../../shared/kernel/background';
import type { Operation, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { tolerate } from '../../../../shared/kernel/tolerant';
import {
  chatAttentionSchema,
  type Chat,
  type ChatAttention,
} from '../../../../shared/schemas/chat.schema';
import type { Project } from '../../../../shared/schemas/project.schema';
import type { Sandbox } from '../../../../shared/schemas/sandbox.schema';
import type { FleetProvider } from '../../../shared/providers/fleet/fleet.provider';
import type { IpcProvider } from '../../../shared/providers/ipc/ipc.provider';
import type { TimerProvider } from '../../../shared/providers/timer/timer.provider';

type Marked = OutputOf<typeof remotesContract.marks>;
type ContextMark = Marked['machines'][number]['contexts'][number];

/** Quanto cada pergunta tem para ser respondida: uma máquina lenta fica sem marcas, não segura nada. */
const MARKS_MS = 5_000;

/** A resposta que não chegou no prazo. */
const LATE: AppError = { code: 'timeout', message: 'A máquina não respondeu a tempo.' };

/** Os eventos de uma máquina que mudam as marcas dela: um chat, um sandbox, a conexão que entra. */
const REREAD: ReadonlySet<string> = new Set([
  chatsEvents.changed.channel,
  sandboxesEvents.changed.channel,
  hostEvents.restored.channel,
]);

/**
 * O que pede o service: um evento que o servidor de uma máquina empurrou (pelo canal; os que não
 * mudam as marcas não releem nada), a frota que mudou (a conexão ou o foco de alguma máquina) ou a
 * leitura das marcas (o handler).
 */
export type Cause =
  | { readonly kind: 'event'; readonly machine: string; readonly channel: string }
  | { readonly kind: 'fleet' }
  | { readonly kind: 'read' };

/** O que se sabe de uma máquina e a leitura dela. */
interface Watched {
  /** Os contextos marcados, da última leitura (`undefined`, nenhuma terminou ainda). */
  contexts: readonly ContextMark[] | undefined;
  /** Uma leitura no ar: até a última pergunta dela responder, mesmo depois do prazo. */
  reading: boolean;
  /** Um gatilho chegou durante a leitura: uma leitura a mais, depois dela. */
  again: boolean;
}

/** O que a posse dos chats de uma máquina usa, lido dela (`undefined`, o que não se leu). */
interface Held {
  readonly projects: readonly Project[] | undefined;
  /** Algum projeto aberto não se descreveu (o caminho de um chat pode ser dele). */
  readonly invalid: boolean;
  readonly sandboxes: readonly Sandbox[] | undefined;
  /** As pastas do `verbo.yaml` de cada raiz, nesta máquina (sem a raiz, não lidas). */
  readonly folders: ReadonlyMap<string, readonly string[]>;
}

/** Um chat que espera a pessoa: a pasta dele e o que ele espera. */
interface Urgent {
  readonly project: string | undefined;
  readonly status: ChatAttention;
}

/** As raízes dos contextos: os projetos abertos que não são pasta de outro. */
function rootsOf(projects: readonly Project[]): readonly string[] {
  return projects.flatMap((one) => (one.primary === undefined ? [one.path] : []));
}

/** Os caminhos onde moram os chats das pastas dadas: cada pasta e a de cada sandbox dela. */
function shelvesOf(folders: readonly string[], sandboxes: readonly Sandbox[]): readonly string[] {
  return folders.flatMap((folder) => [
    folder,
    ...sandboxes.flatMap((sandbox) => (sandbox.project === folder ? [sandbox.path] : [])),
  ]);
}

/**
 * A raiz que guarda o caminho numa das pastas dela (a raiz e os sandboxes dela; depois, as pastas do
 * `verbo.yaml` e os sandboxes delas), com os sandboxes lidos: `undefined` se as pastas de alguma raiz
 * não foram lidas, ou se um projeto não se descreveu; `null`, de nenhuma.
 */
function shelvedIn(
  path: string,
  roots: readonly string[],
  { folders, invalid }: Held,
  sandboxes: readonly Sandbox[],
): string | null | undefined {
  const holds = (places: readonly string[]): boolean => shelvesOf(places, sandboxes).includes(path);
  const owner =
    roots.find((root) => holds([root])) ?? roots.find((root) => holds(folders.get(root) ?? []));
  if (owner !== undefined) return owner;
  if (roots.some((root) => !folders.has(root))) return undefined;
  return invalid ? undefined : null;
}

/**
 * De que contexto é a pasta de um chat: sem pasta, a Pessoal (`''`); a raiz de um projeto aberto,
 * ela; um projeto aberto que é pasta de outro, o `primary` (mesmo sem os sandboxes lidos); a pasta de
 * um sandbox de uma raiz, ou uma pasta do `verbo.yaml` de uma raiz (ou a de um sandbox dela), essa
 * raiz; fora de todo contexto, `null`; sem uma leitura de que isso depende, ou com um projeto que não
 * se descreveu (o caminho pode ser dele), `undefined`.
 *
 * A fonte desta regra é o `ownerOf` do renderer (`useContexts`, em
 * `src/renderer/src/modules/projects/hooks/use-contexts.hook.ts`, com `ownerAmong` e `shelfOf`), que
 * serve à mesa e à barra lateral da máquina em foco: esta é o espelho dela, caso a caso, para as
 * marcas. Mudou lá, muda aqui (e as specs das duas cobrem os mesmos casos).
 */
function ownerOf(path: string | undefined, held: Held): string | null | undefined {
  if (path === undefined) return '';
  if (held.projects === undefined) return undefined;
  const roots = rootsOf(held.projects);
  if (roots.includes(path)) return path;
  const primary = held.projects.find((one) => one.path === path)?.primary;
  if (primary !== undefined) return primary;
  return held.sandboxes === undefined ? undefined : shelvedIn(path, roots, held, held.sandboxes);
}

/** O mais urgente dos estados dados, na ordem da prioridade (`undefined`, nenhum). */
function mostUrgent(statuses: readonly ChatAttention[]): ChatAttention | undefined {
  return chatAttentionSchema.options.find((status) => statuses.includes(status));
}

/** Os contextos marcados, cada um com o estado mais urgente entre os chats dele, pela chave. */
function marksOf(urgent: readonly Urgent[], held: Held): readonly ContextMark[] {
  const owned = urgent.flatMap(({ project, status }) => {
    const key = ownerOf(project, held);
    return key === null || key === undefined ? [] : [{ key, status }];
  });
  const keys = [...new Set(owned.map((one) => one.key))].toSorted();
  return keys.flatMap((key) => {
    const status = mostUrgent(owned.filter((one) => one.key === key).map((one) => one.status));
    return status === undefined ? [] : [{ key, status }];
  });
}

/** Os chats que esperam a pessoa, pelo estado que o servidor apura de cada um. */
function urgentOf(
  chats: readonly Chat[],
  statuses: OutputOf<typeof chatsContract.statuses>['chats'],
): readonly Urgent[] {
  const known = new Map(statuses.map((one) => [one.id, one.status]));
  return chats.flatMap((chat) => {
    const read = chatAttentionSchema.safeParse(known.get(chat.id));
    return read.success ? [{ project: chat.project, status: read.data }] : [];
  });
}

/**
 * As marcas das abas de cada máquina conectada (a local e a em foco também): por contexto, o estado
 * mais urgente entre os chats dele (uma aprovação, depois uma pergunta, depois um chat terminado sem
 * ser visto), e o da máquina, o mais urgente entre os contextos. São lidas da própria máquina, só com
 * as operações que ela já tem (os chats e o estado deles, os projetos abertos, os sandboxes e, quando
 * um chat não é de uma raiz nem de um sandbox dela, as pastas do `verbo.yaml` de cada raiz), e
 * guardadas aqui. A posse é a do `ownerOf` do renderer (veja `ownerOf` acima); uma posse que não se
 * sabe não marca.
 *
 * Uma máquina é relida a cada chat ou sandbox que muda nela e quando a conexão dela entra; a leitura
 * das marcas lê a conectada que nunca foi lida, e responde o que já se sabe, sem esperar. Uma leitura
 * por máquina de cada vez: o que chega durante ela pede uma só a mais, depois dela. Toda pergunta tem
 * prazo e é lida com tolerância a campos novos; sem os chats ou o estado deles (um servidor mais
 * velho, uma resposta que não se lê, o prazo), a máquina fica sem marcas, sem erro. A máquina que
 * deixa de estar conectada é esquecida na hora. As janelas são avisadas (`remotes:marked`) quando as
 * marcas de alguma máquina mudam, e só então.
 */
export class MarksService {
  private readonly machines = new Map<string, Watched>();

  constructor(
    private readonly fleet: FleetProvider,
    private readonly ipc: IpcProvider,
    private readonly timer: TimerProvider,
  ) {}

  execute(cause: Cause): Result<Marked, AppError> {
    if (cause.kind === 'event' && REREAD.has(cause.channel)) this.read(cause.machine);
    if (cause.kind === 'event') return ok(this.marked());
    const states = this.fleet.states();
    if (!states.ok) return states;
    const connected = states.value.flatMap((one) => (one.state === 'connected' ? [one.id] : []));
    if (cause.kind === 'fleet') this.forget(connected);
    if (cause.kind === 'read')
      connected
        .filter((machine) => !this.machines.has(machine))
        .forEach((machine) => this.read(machine));
    return ok(this.marked(connected));
  }

  /** Esquece as máquinas que deixaram de estar conectadas (e avisa, se alguma tinha marcas). */
  private forget(connected: readonly string[]): void {
    const gone = [...this.machines.keys()].filter((machine) => !connected.includes(machine));
    const marked = gone.some((machine) => (this.machines.get(machine)?.contexts ?? []).length > 0);
    gone.forEach((machine) => this.machines.delete(machine));
    if (marked) this.ipc.publish(remotesEvents.marked, {});
  }

  /** Relê uma máquina: agora, ou depois da leitura no ar (uma só a mais, por mais que cheguem). */
  private read(machine: string): void {
    const watched = this.machines.get(machine) ?? {
      contexts: undefined,
      reading: false,
      again: false,
    };
    this.machines.set(machine, watched);
    if (watched.reading) {
      watched.again = true;
      return;
    }
    watched.reading = true;
    watched.again = false;
    const asked: Promise<unknown>[] = [];
    background(
      async () => {
        this.settle(machine, watched, await this.reading(machine, asked));
        await Promise.allSettled(asked);
        this.done(machine, watched);
      },
      () => {
        this.done(machine, watched);
      },
    );
  }

  /** A leitura terminou: a máquina pode ser lida de novo, e é, se algo chegou durante ela. */
  private done(machine: string, watched: Watched): void {
    watched.reading = false;
    if (watched.again && this.machines.get(machine) === watched) this.read(machine);
  }

  /** Guarda o que a leitura achou (se a máquina não foi esquecida no meio) e avisa se mudou. */
  private settle(machine: string, watched: Watched, contexts: readonly ContextMark[]): void {
    if (this.machines.get(machine) !== watched) return;
    const before = JSON.stringify(watched.contexts ?? []);
    watched.contexts = contexts;
    if (JSON.stringify(contexts) !== before) this.ipc.publish(remotesEvents.marked, {});
  }

  /**
   * Lê as marcas de uma máquina: os chats, o estado deles, os projetos e os sandboxes juntos e, se um
   * chat que espera a pessoa só se acha pelas pastas do `verbo.yaml`, as de cada raiz. Cada pergunta
   * feita vai para `asked` (a leitura só acaba quando todas respondem, mesmo depois do prazo).
   */
  private async reading(
    machine: string,
    asked: Promise<unknown>[],
  ): Promise<readonly ContextMark[]> {
    const ask = <T>(operation: Operation<z.ZodType, z.ZodType<T>>, input: unknown) => {
      const question = this.call(machine, operation, input);
      asked.push(question);
      return Promise.race([question, this.timer.sleep(MARKS_MS).then(() => fail(LATE))]);
    };
    const [chats, statuses, projects, sandboxes] = await Promise.all([
      ask(chatsContract.list, {}),
      ask(chatsContract.statuses, {}),
      ask(projectsContract.list, {}),
      ask(sandboxesContract.list, {}),
    ]);
    if (!chats.ok || !statuses.ok) return [];
    const urgent = urgentOf(chats.value.chats, statuses.value.chats);
    const held: Held = {
      projects: projects.ok ? projects.value.projects : undefined,
      invalid: projects.ok && projects.value.invalid.length > 0,
      sandboxes: sandboxes.ok ? sandboxes.value.sandboxes : undefined,
      folders: new Map(),
    };
    const unknown = urgent.some(({ project }) => ownerOf(project, held) === undefined);
    if (!unknown || held.projects === undefined || held.sandboxes === undefined)
      return marksOf(urgent, held);
    const roots = rootsOf(held.projects);
    const folders = await Promise.all(
      roots.map((root) => ask(projectsContract.folders, { path: root })),
    );
    const read = roots.flatMap((root, index) => {
      const found = folders[index];
      if (found?.ok !== true) return [];
      const here = found.value.folders.flatMap((folder) =>
        folder.path === null ? [] : [folder.path],
      );
      return [[root, here] as const];
    });
    return marksOf(urgent, { ...held, folders: new Map(read) });
  }

  /** Chama uma operação na máquina e lê a resposta pelo contrato, tolerando campos novos. */
  private async call<T>(
    machine: string,
    operation: Operation<z.ZodType, z.ZodType<T>>,
    input: unknown,
  ): Promise<Result<T, AppError>> {
    const answered = await this.fleet.call(machine, operation.channel, input);
    if (!answered.ok) return answered;
    const read = tolerate(operation.output, answered.value);
    if (read.success) return ok(read.data);
    return fail({ code: 'invalid-output', message: `${operation.channel}: a resposta não se lê.` });
  }

  /** As máquinas dadas (sem elas, as conhecidas) com algum contexto marcado, com o mais urgente. */
  private marked(machines: readonly string[] = [...this.machines.keys()]): Marked {
    return {
      machines: machines.flatMap((machine) => {
        const contexts = this.machines.get(machine)?.contexts ?? [];
        const status = mostUrgent(contexts.map((one) => one.status));
        return status === undefined ? [] : [{ machine, status, contexts: [...contexts] }];
      }),
    };
  }
}
