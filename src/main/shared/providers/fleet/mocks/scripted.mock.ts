import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import {
  LOCAL_MACHINE,
  type MachineSync,
  type Remote,
} from '../../../../../shared/schemas/remote.schema';
import {
  FleetProvider,
  type FleetChange,
  type FleetSync,
  type MachineState,
  type Release,
} from '../fleet.provider';

/** O roteiro da frota: as máquinas dela e o que cada uma responde. */
export interface FleetScript {
  /** As máquinas (sem isto, só a local, conectada). */
  readonly states?: Result<readonly MachineState[], AppError>;
  /** Por máquina e canal (`<máquina> <canal>`), uma resposta por `call`; acabadas, `no-reply`. */
  readonly replies?: Readonly<Record<string, readonly Result<unknown, AppError>[]>>;
  /** As máquinas (e canais, `<máquina> <canal>`) cuja chamada nunca responde. */
  readonly silent?: readonly string[];
  /**
   * Os canais (`<máquina> <canal>`) cuja chamada só responde (com a resposta do roteiro) quando a
   * spec manda (`release`), uma por vez, na ordem.
   */
  readonly held?: readonly string[];
  readonly sync?: Result<FleetSync, AppError>;
  readonly focused?: Result<string, AppError>;
  readonly reconnect?: Result<string, AppError>;
  /** A interface dona da frota (sem isto, a 1.0.0, instalada). */
  readonly release?: Result<Release, AppError>;
}

const RELEASE: Release = { version: '1.0.0', development: false };

const HERE: MachineState = {
  id: LOCAL_MACHINE,
  name: 'aqui',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server: { id: 'srv-here', name: 'aqui', version: '1.0.0', build: 'b1' },
  focused: true,
};

/**
 * Uma frota que responde o roteiro e registra o que pediram a ela; as chamadas seguradas respondem
 * quando a spec as solta. O que se marca de uma máquina (`mark`) aparece no `states` dela; `place`
 * troca as máquinas (uma remota que voltou noutra versão).
 */
export class ScriptedMock extends FleetProvider {
  readonly calls: unknown[] = [];
  readonly marks: (readonly [string, MachineSync])[] = [];
  private placed: Result<readonly MachineState[], AppError> | undefined;
  private current: string = LOCAL_MACHINE;
  private readonly answered = new Map<string, number>();
  private readonly listeners: ((machine: string, channel: string, data: unknown) => void)[] = [];
  private readonly watchers: ((change: FleetChange) => void)[] = [];
  private readonly holding = new Map<string, (() => void)[]>();

  constructor(private readonly script: FleetScript = {}) {
    super();
  }

  override sync(remotes: readonly Remote[]): Result<FleetSync, AppError> {
    this.calls.push(['sync', remotes]);
    return this.script.sync ?? ok({ opened: remotes.map((remote) => remote.id), closed: [] });
  }

  override call(
    machine: string | null,
    channel: string,
    input: unknown,
  ): Promise<Result<unknown, AppError>> {
    this.calls.push(['call', machine, channel, input]);
    const key = `${machine ?? this.current} ${channel}`;
    if (this.script.silent?.includes(key)) return new Promise(() => {});
    const index = this.answered.get(key) ?? 0;
    this.answered.set(key, index + 1);
    const reply =
      this.script.replies?.[key]?.[index] ??
      fail({ code: 'no-reply', message: `Sem resposta para ${key}.` });
    if (!this.script.held?.includes(key)) return Promise.resolve(reply);
    return new Promise((done) => {
      this.holding.set(key, [...(this.holding.get(key) ?? []), () => done(reply)]);
    });
  }

  /** Solta a resposta da chamada mais antiga que espera no canal (`<máquina> <canal>`). */
  release(key: string): void {
    const [first, ...rest] = this.holding.get(key) ?? [];
    this.holding.set(key, rest);
    first?.();
  }

  override focus(machine: string): Result<string, AppError> {
    this.calls.push(['focus', machine]);
    const states = this.states();
    if (!states.ok) return states;
    if (!states.value.some((item) => item.id === machine))
      return fail({ code: 'not-found', message: `A máquina ${machine} não existe.` });
    this.current = machine;
    return ok(machine);
  }

  override focused(): Result<string, AppError> {
    return this.script.focused ?? ok(this.current);
  }

  override states(): Result<readonly MachineState[], AppError> {
    const states = this.placed ?? this.script.states ?? ok([HERE]);
    if (!states.ok) return states;
    const marked = new Map(this.marks);
    return ok(
      states.value.map((machine) => {
        const sync = marked.get(machine.id);
        return sync === undefined ? machine : { ...machine, sync };
      }),
    );
  }

  override release(): Result<Release, AppError> {
    return this.script.release ?? ok(RELEASE);
  }

  override mark(machine: string, sync: MachineSync): Result<MachineSync, AppError> {
    const states = this.states();
    if (!states.ok) return states;
    if (!states.value.some((item) => item.id === machine))
      return fail({ code: 'not-found', message: `A máquina ${machine} não existe.` });
    this.marks.push([machine, sync]);
    this.change('state');
    return ok(sync);
  }

  /** As máquinas passam a ser estas. */
  place(states: readonly MachineState[]): void {
    this.placed = ok(states);
  }

  override reconnect(machine: string): Result<string, AppError> {
    this.calls.push(['reconnect', machine]);
    return this.script.reconnect ?? ok(machine);
  }

  override close(): Result<number, AppError> {
    this.calls.push(['close']);
    return ok(0);
  }

  override listen(
    listener: (machine: string, channel: string, data: unknown) => void,
  ): Result<boolean, AppError> {
    this.listeners.push(listener);
    return ok(true);
  }

  override watch(listener: (change: FleetChange) => void): Result<boolean, AppError> {
    this.watchers.push(listener);
    return ok(true);
  }

  /** Um evento chega do servidor de uma máquina. */
  push(machine: string, channel: string, data: unknown): void {
    this.listeners.forEach((listener) => listener(machine, channel, data));
  }

  /** A frota muda (o foco, ou a conexão de alguma máquina). */
  change(change: FleetChange): void {
    this.watchers.forEach((watcher) => watcher(change));
  }
}
