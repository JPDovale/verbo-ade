import type { DeviceLogin } from '../../../shared/providers/code-host/code-host.provider';

/** Os logins da hospedagem em andamento, por conta. Só na memória: um login não sobrevive ao servidor. */
export class FlowsRepository {
  private readonly flows = new Map<string, DeviceLogin>();

  /** Guarda o login da conta; um anterior, se ainda estiver rodando, é cancelado. */
  save(id: string, flow: DeviceLogin): void {
    this.flows.get(id)?.cancel();
    this.flows.set(id, flow);
  }

  find(id: string): DeviceLogin | undefined {
    return this.flows.get(id);
  }

  /** Esquece o login da conta (só se ainda for aquele: um login novo pode tê-lo trocado). */
  forget(id: string, flow: DeviceLogin): void {
    if (this.flows.get(id) === flow) this.flows.delete(id);
  }
}
