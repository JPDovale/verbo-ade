import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { LOCAL_MACHINE, type Remote } from '../../../../../shared/schemas/remote.schema';
import {
  FleetProvider,
  type FleetChange,
  type FleetSync,
  type MachineState,
} from '../fleet.provider';

/** O roteiro da frota: as máquinas dela e o que cada uma responde. */
export interface FleetScript {
  /** As máquinas (sem isto, só a local, conectada). */
  readonly states?: Result<readonly MachineState[], AppError>;
  /** Por máquina e canal (`<máquina> <canal>`), uma resposta por `call`; acabadas, `no-reply`. */
  readonly replies?: Readonly<Record<string, readonly Result<unknown, AppError>[]>>;
  /** As máquinas (e canais, `<máquina> <canal>`) cuja chamada nunca responde. */
  readonly silent?: readonly string[];
  readonly sync?: Result<FleetSync, AppError>;
  readonly focused?: Result<string, AppError>;
  readonly reconnect?: Result<string, AppError>;
}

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

/** Uma frota que responde o roteiro e registra o que pediram a ela. */
export class ScriptedMock extends FleetProvider {
  readonly calls: unknown[] = [];
  private current: string = LOCAL_MACHINE;
  private readonly answered = new Map<string, number>();
  private readonly listeners: ((machine: string, channel: string, data: unknown) => void)[] = [];
  private readonly watchers: ((change: FleetChange) => void)[] = [];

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
    return Promise.resolve(
      this.script.replies?.[key]?.[index] ??
        fail({ code: 'no-reply', message: `Sem resposta para ${key}.` }),
    );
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
    return this.script.states ?? ok([HERE]);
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
