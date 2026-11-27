import type { SignInFlow } from '../../../../shared/kernel/command';

/** Os logins por assinatura em andamento, por conta. Só na memória: um login não sobrevive ao app. */
export class LoginsRepository {
  private readonly flows = new Map<string, SignInFlow>();

  /** Guarda o login da conta; um anterior, se ainda estiver rodando, é cancelado. */
  save(id: string, flow: SignInFlow): void {
    this.flows.get(id)?.cancel();
    this.flows.set(id, flow);
  }

  find(id: string): SignInFlow | undefined {
    return this.flows.get(id);
  }

  /** Esquece o login da conta (só se ainda for aquele: um login novo pode tê-lo trocado). */
  forget(id: string, flow: SignInFlow): void {
    if (this.flows.get(id) === flow) this.flows.delete(id);
  }
}
