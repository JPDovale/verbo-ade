import type { z } from 'zod';
import { codeHostContract, codeHostEvents } from '../../../../shared/contracts/code-host.contract';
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
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { tolerate } from '../../../../shared/kernel/tolerant';
import type { CodeHostAccount } from '../../../../shared/schemas/code-host.schema';
import type { Connection } from '../../../../shared/schemas/connection.schema';
import type { MachineLimits, MachineOccupancy } from '../../../../shared/schemas/machine.schema';
import type { MachineAccount, MachineJobs } from '../../../../shared/schemas/remote.schema';
import type { FleetProvider } from '../../../shared/providers/fleet/fleet.provider';
import type { TimerProvider } from '../../../shared/providers/timer/timer.provider';

/** Quanto cada pergunta tem para ser respondida: uma máquina lenta não segura as outras partes. */
const DETAILS_MS = 5_000;

/** A resposta que não chegou no prazo. */
const LATE: AppError = { code: 'timeout', message: 'A máquina não respondeu a tempo.' };

/**
 * O que pede uma releitura: o canal de um evento da máquina (os outros não releem nada), a amostra do
 * overview (`sample`) ou a conferência do login de 5 em 5 minutos (`recheck`).
 */
export interface Asked {
  readonly machine: string;
  readonly cause: string;
}

/** Os limites e as contas de uma máquina, os que já foram lidos. */
export interface Details {
  readonly jobs?: MachineJobs;
  readonly accounts?: MachineAccount[];
}

/** Uma parte do que se sabe de uma máquina: a leitura (sem ela, `undefined`) e se há uma pergunta no ar. */
interface Part<T> {
  value: T | undefined;
  asking: boolean;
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
  readonly connections: Part<readonly Connection[]>;
  readonly hosted: Part<Hosted>;
  /** O login de cada conta de provedor, pelo id. */
  readonly statuses: Map<string, Part<SignIn>>;
}

/** O que se relê: uma das partes, ou as contas (as de provedor, com o login, e as da hospedagem). */
type Reread = 'limits' | 'tests' | 'sandboxes' | 'accounts';

const EVERYTHING: readonly Reread[] = ['limits', 'tests', 'sandboxes', 'accounts'];

/** O que cada causa relê (a amostra, só quando nada foi lido nem está sendo lido). */
const CAUSES: Readonly<Record<string, readonly Reread[]>> = {
  [hostEvents.restored.channel]: EVERYTHING,
  [machineEvents.changed.channel]: ['limits'],
  [testsEvents.changed.channel]: ['tests'],
  [sandboxesEvents.changed.channel]: ['sandboxes'],
  [connectionsEvents.changed.channel]: ['accounts'],
  [codeHostEvents.changed.channel]: ['accounts'],
  sample: EVERYTHING,
};

function part<T>(): Part<T> {
  return { value: undefined, asking: false };
}

/** Nada lido nem sendo lido: a amostra do overview pode ler tudo. */
function untouched(known: Known): boolean {
  const parts = [known.limits, known.tests, known.sandboxes, known.connections, known.hosted];
  return parts.every((each) => each.value === undefined && !each.asking);
}

/** Um limite, com a ocupação dele (cada um `null` sem leitura). */
function jobOf(limit: number | null | undefined, occupancy: MachineOccupancy | undefined) {
  return { limit: limit ?? null, occupancy: occupancy ?? null };
}

/**
 * Os limites de testes e de sandboxes de cada máquina, com a ocupação, e as contas conectadas nela,
 * lidos da própria máquina e guardados aqui. Cada evento dela relê só a parte que mudou (a conexão
 * que entra, tudo); a amostra do overview lê tudo quando nada foi lido nem está sendo lido, e a
 * conferência de 5 em 5 minutos pergunta de novo o login de cada conta de provedor já conhecida, sem
 * reler a lista (a conta fica com o status de antes até a resposta). Toda pergunta tem prazo e é
 * lida com tolerância a campos novos; uma parte não é perguntada de novo enquanto a pergunta de antes
 * não respondeu (nem depois do prazo); a que falha (ou que o servidor, mais velho, não tem) fica sem
 * leitura, e as outras seguem. As contas aparecem logo, com o login `null` (conferindo), e um login
 * que não se lê vira desconectado, com o motivo.
 */
export class DetailsService {
  private readonly machines = new Map<string, Known>();

  constructor(
    private readonly fleet: FleetProvider,
    private readonly timer: TimerProvider,
  ) {}

  execute({ machine, cause }: Asked): Details {
    const known = this.knownOf(machine);
    const readers: Readonly<Record<Reread, () => void>> = {
      limits: () => this.load(machine, known.limits, machineContract.limits),
      tests: () => this.load(machine, known.tests, testsContract.occupancy),
      sandboxes: () => this.load(machine, known.sandboxes, sandboxesContract.occupancy),
      accounts: () => this.accounts(machine, known),
    };
    const rereads = cause === 'sample' && !untouched(known) ? [] : (CAUSES[cause] ?? []);
    rereads.forEach((reread) => readers[reread]());
    if (cause === 'recheck') this.recheck(machine, known);
    return this.detailsOf(known);
  }

  private knownOf(machine: string): Known {
    const found = this.machines.get(machine);
    if (found !== undefined) return found;
    const known: Known = {
      limits: part(),
      tests: part(),
      sandboxes: part(),
      connections: part(),
      hosted: part(),
      statuses: new Map(),
    };
    this.machines.set(machine, known);
    return known;
  }

  /** Relê uma parte de uma operação só (sem pergunta no ar): a resposta, ou nada. */
  private load<T>(machine: string, slot: Part<T>, operation: Operation<z.ZodType, z.ZodType<T>>) {
    if (slot.asking) return;
    void this.ask(slot, () => this.call(machine, operation, {})).then((read) => {
      slot.value = read.ok ? read.value : undefined;
    });
  }

  /** Relê as contas: as de provedor (e depois o login de cada uma) e as da hospedagem do código. */
  private accounts(machine: string, known: Known): void {
    if (!known.connections.asking)
      void this.ask(known.connections, () =>
        this.call(machine, connectionsContract.list, {}).then((read) =>
          read.ok ? ok(read.value.connections) : read,
        ),
      ).then((read) => {
        known.connections.value = read.ok ? read.value : undefined;
        const ids = new Set((known.connections.value ?? []).map((connection) => connection.id));
        [...known.statuses.keys()]
          .filter((id) => !ids.has(id))
          .forEach((id) => known.statuses.delete(id));
        this.recheck(machine, known);
      });
    if (!known.hosted.asking)
      void this.ask(known.hosted, () => this.hosted(machine)).then((read) => {
        known.hosted.value = read.ok ? read.value : undefined;
      });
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

  /** Pergunta de novo o login de cada conta de provedor conhecida (a que já tem pergunta no ar, não). */
  private recheck(machine: string, known: Known): void {
    for (const { id } of known.connections.value ?? []) {
      const status = known.statuses.get(id) ?? part<SignIn>();
      known.statuses.set(id, status);
      if (status.asking) continue;
      void this.ask(status, () => this.call(machine, connectionsContract.status, { id })).then(
        (read) => {
          status.value = read.ok
            ? { signedIn: read.value.signedIn, detail: read.value.detail }
            : { signedIn: false, detail: read.error.message };
        },
      );
    }
  }

  /**
   * Faz a pergunta com prazo: a parte fica perguntando até a resposta chegar (mesmo depois do prazo,
   * para as perguntas não se empilharem numa máquina que não responde).
   */
  private ask<T>(
    slot: Part<unknown>,
    question: () => Promise<Result<T, AppError>>,
  ): Promise<Result<T, AppError>> {
    slot.asking = true;
    const asked = question();
    void asked.finally(() => {
      slot.asking = false;
    });
    return Promise.race([asked, this.timer.sleep(DETAILS_MS).then(() => fail(LATE))]);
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
    return read.success
      ? ok(read.data)
      : fail({ code: 'invalid-output', message: `${operation.channel}: resposta que não se lê.` });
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

/** Os limites com a ocupação, quando algum deles já foi lido. */
function jobsOf({ limits, tests, sandboxes }: Known): MachineJobs | undefined {
  if ([limits, tests, sandboxes].every((slot) => slot.value === undefined)) return undefined;
  return {
    tests: jobOf(limits.value?.tests, tests.value),
    sandboxes: jobOf(limits.value?.sandboxes, sandboxes.value),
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
