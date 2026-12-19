import type { z } from 'zod';
import { codeHostContract, codeHostEvents } from '../../../../shared/contracts/code-host.contract';
import { commandsContract, commandsEvents } from '../../../../shared/contracts/commands.contract';
import {
  connectionsContract,
  connectionsEvents,
} from '../../../../shared/contracts/connections.contract';
import { hostEvents } from '../../../../shared/contracts/host.contract';
import { machineContract, machineEvents } from '../../../../shared/contracts/machine.contract';
import {
  sandboxesContract,
  sandboxesEvents,
} from '../../../../shared/contracts/sandboxes.contract';
import { testsContract, testsEvents } from '../../../../shared/contracts/tests.contract';
import type { Operation } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { answerOf } from '../../../../shared/kernel/tolerant';
import type { CodeHostAccount } from '../../../../shared/schemas/code-host.schema';
import type { Connection } from '../../../../shared/schemas/connection.schema';
import type { MachineLimits, MachineOccupancy } from '../../../../shared/schemas/machine.schema';
import type { MachineAccount, MachineJobs } from '../../../../shared/schemas/remote.schema';
import type { FleetProvider } from '../../../shared/providers/fleet/fleet.provider';

/** O erro de uma operação que o servidor de lá (mais velho) não tem. */
const MISSING = 'unknown-channel';

/**
 * O que pede uma releitura: o canal de um evento da máquina (os outros não releem nada), a amostra do
 * overview (`sample`) ou a conferência do login de 5 em 5 minutos (`recheck`).
 */
export interface Asked {
  readonly machine: string;
  readonly cause: string;
}

/** Os limites (com a ocupação) e as contas de uma máquina, os que já foram lidos. */
export interface Details {
  readonly jobs?: MachineJobs;
  readonly accounts?: MachineAccount[];
}

/** Uma parte do que se sabe de uma máquina: a leitura (sem ela, `undefined`) e se há uma pergunta no ar. */
interface Part<T> {
  value: T | undefined;
  asking: boolean;
  /** Pediram de novo com a pergunta no ar: quando ela responder, pergunta-se mais uma vez. */
  again: boolean;
  /** O servidor de lá (mais velho) não tem a operação: a amostra não pergunta até a conexão voltar. */
  missing: boolean;
  /** A pergunta mais recente: só a resposta dela conta (a de antes da conexão voltar, não). */
  round: number;
  /** As falhas seguidas (fora a operação que o servidor de lá não tem): no limite, a amostra pula. */
  failed: number;
}

/** O login de uma conta de provedor. */
interface SignIn {
  readonly signedIn: boolean;
  readonly detail: string;
}

/** A hospedagem do código (o id dela) e as contas dela na máquina. */
interface Hosted {
  readonly host: string;
  readonly accounts: readonly CodeHostAccount[];
}

/** Tudo o que se sabe de uma máquina, parte por parte. */
interface Known {
  readonly limits: Part<MachineLimits>;
  readonly tests: Part<MachineOccupancy>;
  readonly sandboxes: Part<MachineOccupancy>;
  readonly commands: Part<MachineOccupancy>;
  readonly connections: Part<readonly Connection[]>;
  readonly hosted: Part<Hosted>;
  /** O login de cada conta de provedor, pelo id. */
  readonly statuses: Map<string, Part<SignIn>>;
}

/** O que se relê: cada parte lida de uma operação (ou duas, na hospedagem), sem os logins. */
type Reread = 'limits' | 'tests' | 'sandboxes' | 'commands' | 'connections' | 'hosted';

/** As contas: as de provedor (e depois o login de cada uma) e as da hospedagem do código. */
const ACCOUNTS: readonly Reread[] = ['connections', 'hosted'];

const EVERYTHING: readonly Reread[] = ['limits', 'tests', 'sandboxes', 'commands', ...ACCOUNTS];

/** A amostra do overview: relê só as partes sem leitura nem pergunta no ar. */
const SAMPLE = 'sample';

/** As falhas seguidas de uma parte que a amostra tenta: depois delas, ela deixa a parte de lado. */
const FAILURES = 3;

/** O que cada causa relê. */
const CAUSES: Readonly<Record<string, readonly Reread[]>> = {
  [hostEvents.restored.channel]: EVERYTHING,
  [machineEvents.changed.channel]: ['limits'],
  [testsEvents.changed.channel]: ['tests'],
  [sandboxesEvents.changed.channel]: ['sandboxes'],
  [commandsEvents.changed.channel]: ['commands'],
  [connectionsEvents.changed.channel]: ACCOUNTS,
  [codeHostEvents.changed.channel]: ACCOUNTS,
  [SAMPLE]: EVERYTHING,
};

function part<T>(): Part<T> {
  return { value: undefined, asking: false, again: false, missing: false, round: 0, failed: 0 };
}

/**
 * Guarda a resposta de uma parte: a leitura, que zera as falhas seguidas; numa falha, a leitura de
 * antes fica e conta mais uma, menos quando o servidor de lá (mais velho) não tem a operação, que
 * deixa a parte sem leitura.
 */
function settle<T>(slot: Part<T>, read: Result<T, AppError>): void {
  slot.missing = !read.ok && read.error.code === MISSING;
  slot.failed = read.ok || slot.missing ? 0 : slot.failed + 1;
  if (read.ok || slot.missing) slot.value = read.ok ? read.value : undefined;
}

/** As partes de uma máquina lidas de uma operação (ou duas, na hospedagem), sem os logins. */
function partsOf(known: Known): Part<unknown>[] {
  return [
    known.limits,
    known.tests,
    known.sandboxes,
    known.commands,
    known.connections,
    known.hosted,
  ];
}

/**
 * Sem leitura nem pergunta no ar (fora a operação que o servidor de lá não tem e a que já falhou
 * {@link FAILURES} vezes seguidas): a amostra do overview a lê.
 */
function unread(slot: Part<unknown>): boolean {
  return slot.value === undefined && !slot.asking && !slot.missing && slot.failed < FAILURES;
}

/**
 * Deixada de lado pela amostra (falhou {@link FAILURES} vezes seguidas, sem leitura nem pergunta no
 * ar): a conferência de 5 em 5 minutos a pergunta mais uma vez, sem zerar a contagem.
 */
function aside(slot: Part<unknown>): boolean {
  return slot.failed >= FAILURES && slot.value === undefined && !slot.asking && !slot.missing;
}

/**
 * A conexão voltou: cada parte (e cada login) pode ser perguntada de novo, mesmo com a pergunta da
 * conexão que caiu no ar, e o que o servidor de lá não tinha também (ele pode ter mudado); as
 * falhas seguidas recomeçam do zero.
 */
function reopen(known: Known): void {
  [...partsOf(known), ...known.statuses.values()].forEach((each) => {
    each.asking = false;
    each.again = false;
    each.missing = false;
    each.failed = 0;
  });
}

/**
 * Faz a pergunta, a menos que a da parte ainda esteja no ar: aí `again` pergunta mais uma vez, quando
 * ela responder (as perguntas não se empilham numa máquina lenta). A resposta é guardada quando chega,
 * por mais que demore; a de uma pergunta que uma mais nova substituiu (a conexão voltou) não conta.
 */
function ask<T>(
  slot: Part<unknown>,
  question: () => Promise<Result<T, AppError>>,
  answered: (read: Result<T, AppError>) => void,
  again?: () => void,
): void {
  if (slot.asking) {
    slot.again = true;
    return;
  }
  const round = slot.round + 1;
  slot.round = round;
  slot.asking = true;
  void question().then((read) => {
    if (slot.round !== round) return;
    slot.asking = false;
    answered(read);
    if (!slot.again) return;
    slot.again = false;
    again?.();
  });
}

/** Um limite, com a ocupação dele: sem os limites lidos, o limite não vem; sem a ocupação, `null`. */
function jobOf(limit: number | null | undefined, occupancy: MachineOccupancy | undefined) {
  return { ...(limit === undefined ? {} : { limit }), occupancy: occupancy ?? null };
}

/**
 * Os limites de testes, de sandboxes e de comandos de cada máquina, com a ocupação, e as contas
 * conectadas nela, lidos da própria máquina e guardados aqui. Cada evento dela relê só a parte que mudou (a conexão
 * que entra, tudo); a amostra do overview relê cada parte sem leitura (a que falhou é perguntada de
 * novo nas amostras seguintes até falhar 3 vezes seguidas; depois, só o evento dela, a conexão que
 * volta ou a conferência a perguntam), e a conferência de 5 em 5 minutos pergunta de novo o login de
 * cada conta de provedor já conhecida, sem reler a lista, pergunta mais uma vez cada parte que a
 * amostra deixou de lado e esquece as máquinas que saíram da frota. Toda pergunta é lida com
 * tolerância a campos novos, e a resposta vale quando chega, por
 * mais que demore: até lá, a parte fica com a leitura de antes (as contas aparecem logo, com o login
 * `null`, conferindo). Uma parte não é perguntada de novo enquanto a pergunta de antes não
 * respondeu: o pedido que chega nesse meio-tempo fica guardado e vira uma pergunta só, quando ela
 * responder. A que falha fica com a última leitura (uma lista de contas que falha não apaga conta
 * nem login; um login que falha sem nenhum antes fica desconectado, com o motivo), e as outras
 * seguem; a que o servidor de lá, mais velho, não tem fica sem leitura e não é perguntada pela
 * amostra até a conexão voltar.
 */
export class DetailsService {
  private readonly machines = new Map<string, Known>();

  constructor(private readonly fleet: FleetProvider) {}

  execute({ machine, cause }: Asked): Details {
    const known = this.knownOf(machine);
    const readers: Readonly<Record<Reread, () => void>> = {
      limits: () => {
        this.load(machine, known.limits, machineContract.limits);
      },
      tests: () => {
        this.load(machine, known.tests, testsContract.occupancy);
      },
      sandboxes: () => {
        this.load(machine, known.sandboxes, sandboxesContract.occupancy);
      },
      commands: () => {
        this.load(machine, known.commands, commandsContract.occupancy);
      },
      connections: () => {
        this.list(machine, known);
      },
      hosted: () => {
        this.host(machine, known);
      },
    };
    if (cause === hostEvents.restored.channel) reopen(known);
    (CAUSES[cause] ?? [])
      .filter((reread) => cause !== SAMPLE || unread(known[reread]))
      .forEach((reread) => {
        if (cause !== SAMPLE) known[reread].failed = 0;
        readers[reread]();
      });
    if (cause === 'recheck') {
      this.forget(machine);
      this.recheck(machine, known);
      EVERYTHING.filter((reread) => aside(known[reread])).forEach((reread) => {
        readers[reread]();
      });
    }
    return this.detailsOf(known);
  }

  /**
   * Esquece as máquinas que saíram da frota, menos a conferida agora (a conferência de 5 em 5 minutos
   * limpa o que sobrou).
   */
  private forget(machine: string): void {
    const states = this.fleet.states();
    if (!states.ok) return;
    const listed = new Set([machine, ...states.value.map((state) => state.id)]);
    [...this.machines.keys()]
      .filter((id) => !listed.has(id))
      .forEach((id) => this.machines.delete(id));
  }

  private knownOf(machine: string): Known {
    const found = this.machines.get(machine);
    if (found !== undefined) return found;
    const known: Known = {
      limits: part(),
      tests: part(),
      sandboxes: part(),
      commands: part(),
      connections: part(),
      hosted: part(),
      statuses: new Map(),
    };
    this.machines.set(machine, known);
    return known;
  }

  /** Relê uma parte de uma operação só (com uma pergunta no ar, de novo quando ela responder). */
  private load<T>(machine: string, slot: Part<T>, operation: Operation<z.ZodType, z.ZodType<T>>) {
    ask(
      slot,
      () => this.call(machine, operation, {}),
      (read) => {
        settle(slot, read);
      },
      () => {
        this.load(machine, slot, operation);
      },
    );
  }

  /**
   * Relê a lista das contas de provedor e, depois dela, o login de cada uma. Só uma lista lida apaga
   * o login das contas que saíram.
   */
  private list(machine: string, known: Known): void {
    const slot = known.connections;
    const question = () =>
      this.call(machine, connectionsContract.list, {}).then((read) =>
        read.ok ? ok(read.value.connections) : read,
      );
    ask(
      slot,
      question,
      (read) => {
        settle(slot, read);
        if (!read.ok) return;
        const ids = new Set(read.value.map((connection) => connection.id));
        [...known.statuses.keys()]
          .filter((id) => !ids.has(id))
          .forEach((id) => known.statuses.delete(id));
        this.recheck(machine, known);
      },
      () => {
        this.list(machine, known);
      },
    );
  }

  /** Relê a hospedagem do código e as contas dela. */
  private host(machine: string, known: Known): void {
    const slot = known.hosted;
    ask(
      slot,
      () => this.hosted(machine),
      (read) => {
        settle(slot, read);
      },
      () => {
        this.host(machine, known);
      },
    );
  }

  /** A hospedagem do código (o id) e as contas dela, lidas juntas. */
  private async hosted(machine: string): Promise<Result<Hosted, AppError>> {
    const [described, listed] = await Promise.all([
      this.call(machine, codeHostContract.describe, {}),
      this.call(machine, codeHostContract.list, {}),
    ]);
    if (!described.ok) return described;
    if (!listed.ok) return listed;
    return ok({ host: described.value.id, accounts: listed.value.accounts });
  }

  /**
   * Pergunta de novo o login de cada conta de provedor conhecida (a que já tem pergunta no ar, não).
   * Um login que falha fica com o de antes; sem nenhum, desconectado, com o motivo.
   */
  private recheck(machine: string, known: Known): void {
    for (const { id } of known.connections.value ?? []) {
      const status = known.statuses.get(id) ?? part<SignIn>();
      known.statuses.set(id, status);
      ask(
        status,
        () => this.call(machine, connectionsContract.status, { id }),
        (read) => {
          if (read.ok) status.value = { signedIn: read.value.signedIn, detail: read.value.detail };
          else status.value ??= { signedIn: false, detail: read.error.message };
        },
      );
    }
  }

  /** Chama uma operação na máquina e lê a resposta pelo contrato, tolerando campos novos. */
  private async call<T>(
    machine: string,
    operation: Operation<z.ZodType, z.ZodType<T>>,
    input: unknown,
  ): Promise<Result<T, AppError>> {
    return answerOf(operation, await this.fleet.call(machine, operation.channel, input));
  }

  /** O que já foi lido da máquina: sem nada lido de uma parte, ela não vem. */
  private detailsOf(known: Known): Details {
    const jobs = jobsOf(known);
    const accounts = accountsOf(known);
    return {
      ...(jobs === undefined ? {} : { jobs }),
      ...(accounts === undefined ? {} : { accounts }),
    };
  }
}

/**
 * Os limites com a ocupação, quando algum deles já foi lido; os comandos, só com a ocupação deles lida
 * (um servidor mais velho, sem a operação, não os diz).
 */
function jobsOf({ limits, tests, sandboxes, commands }: Known): MachineJobs | undefined {
  if ([limits, tests, sandboxes, commands].every((slot) => slot.value === undefined))
    return undefined;
  return {
    tests: jobOf(limits.value?.tests, tests.value),
    sandboxes: jobOf(limits.value?.sandboxes, sandboxes.value),
    ...(commands.value === undefined
      ? {}
      : { commands: jobOf(limits.value?.commands, commands.value) }),
  };
}

/** As contas de provedor (com o login de cada uma) e as da hospedagem, quando alguma lista já foi lida. */
function accountsOf({ connections, hosted, statuses }: Known): MachineAccount[] | undefined {
  if (connections.value === undefined && hosted.value === undefined) return undefined;
  const providers = (connections.value ?? []).map(({ id, provider, label }): MachineAccount => ({
    kind: 'provider',
    id,
    provider,
    label,
    status: statuses.get(id)?.value ?? null,
  }));
  const host = hosted.value;
  const hosts =
    host === undefined
      ? []
      : host.accounts.map(({ id, login }): MachineAccount => ({
          kind: 'code-host',
          id,
          host: host.host,
          login,
        }));
  return [...providers, ...hosts];
}
