import { connectionsEvents } from '../../../../shared/contracts/connections.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Connection } from '../../../../shared/schemas/connection.schema';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';
import type { RegistryRepository } from '../repositories/registry.repository';
import type { AccountService } from './account.service';
import type { RuntimeService } from './runtime.service';

/** Por quanto tempo os modelos que um harness listou valem, antes de perguntar de novo (em ms). */
const FRESH = 60 * 60 * 1000;

/**
 * Os modelos de cada harness, perguntados a ele mesmo pela primeira conta dele que responde (um
 * modelo novo do provedor chega sem mudar o app). Um harness que listou há menos de uma hora, ou sem
 * conta que responda, fica como está; quando algum muda, os clientes são avisados
 * (`connections:harnesses`). Uma rodada pedida no meio de outra espera a mesma.
 */
export class ModelsService {
  /** Quando cada harness listou os modelos pela última vez (em ms). */
  private readonly listedAt = new Map<string, number>();

  private running: Promise<Result<boolean, AppError>> | undefined;

  constructor(
    private readonly registry: RegistryRepository,
    private readonly accounts: AccountService,
    private readonly runtimes: RuntimeService,
    private readonly transport: TransportProvider,
  ) {}

  /** Pergunta aos harnesses que não listaram há pouco (`now`, em ms); true se algum mudou. */
  execute(now: number): Promise<Result<boolean, AppError>> {
    this.running ??= this.round(now).finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  private async round(now: number): Promise<Result<boolean, AppError>> {
    const connections = this.registry.list();
    if (!connections.ok) return connections;
    const due = this.runtimes.descriptors
      .map((descriptor) => descriptor.id)
      .filter((id) => now - (this.listedAt.get(id) ?? -Infinity) >= FRESH);
    const changed = await Promise.all(due.map((id) => this.refresh(id, connections.value, now)));
    const any = changed.includes(true);
    if (any) this.transport.publish(connectionsEvents.harnesses, {});
    return ok(any);
  }

  /** Os modelos do harness pela primeira conta dele que responde; true se não são os de antes. */
  private async refresh(
    provider: string,
    connections: readonly Connection[],
    now: number,
  ): Promise<boolean> {
    const harness = this.runtimes.execute(provider);
    if (!harness) return false;
    const { models, defaultModel } = harness.descriptor;
    const before = JSON.stringify({ models, defaultModel });
    for (const connection of connections.filter((one) => one.provider === provider)) {
      const account = this.accounts.execute(connection.id);
      const listed = account.ok ? await harness.models(account.value.environment) : account;
      if (listed.ok) {
        this.listedAt.set(provider, now);
        return JSON.stringify(listed.value) !== before;
      }
    }
    return false;
  }
}
