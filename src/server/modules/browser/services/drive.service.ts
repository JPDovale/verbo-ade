import type {
  BrowserAction,
  BrowserCommand,
  BrowserReply,
  TabId,
  TabOwner,
} from '../../../../shared/schemas/browser.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { RelayRepository } from '../repositories/relay.repository';

/** Quanto um pedido espera uma interface aparecer (ela pode estar voltando de uma queda). */
const GRACE_MS = 5_000;
/** Quanto um pedido espera a resposta do navegador (uma página lenta, uma captura). */
const REPLY_MS = 90_000;

/** A resposta quando nenhuma interface pega o pedido. */
const NOBODY: BrowserReply = {
  text: 'Nenhuma janela do Verbo ADE ligada a este servidor está aberta: o navegador embutido mora na interface. Peça à pessoa para abrir o app e tente de novo.',
};

/** A resposta quando a interface pegou o pedido e não respondeu a tempo. */
const SILENT: BrowserReply = {
  text: 'O navegador não respondeu a tempo (a interface pode ter fechado ou perdido a conexão). Tente de novo.',
};

/**
 * Um pedido de um chat ao navegador embutido: vai à interface piloto pelo revezamento e volta com a
 * resposta (ou com o motivo de ela não vir, que também é contado ao modelo). Sem interface, ele espera
 * um pouco na fila (ela pode estar voltando de uma queda); sem nenhuma a tempo, ou sem resposta, o
 * motivo volta como resposta. Esperar na página soma o que ele pede esperar ao tempo da resposta.
 */
export class DriveService {
  constructor(
    private readonly relay: RelayRepository,
    private readonly clock: ClockProvider,
  ) {}

  execute(owner: TabOwner, tab: TabId | undefined, action: BrowserAction): Promise<BrowserReply> {
    const token = this.clock.token();
    const id = `${owner.chat}-${token.ok ? token.value : 'x'}`;
    const command: BrowserCommand = { id, owner, ...(tab === undefined ? {} : { tab }), action };
    const replied = this.relay.expect(id);
    if (!this.relay.dispatch(command)) {
      this.relay.hold(command);
      this.after(GRACE_MS, () => {
        if (this.relay.drop(id)) this.relay.answer(id, NOBODY);
      });
    }
    const waited = action.kind === 'wait' ? (action.seconds ?? 30) * 1000 : 0;
    this.after(REPLY_MS + waited, () => this.relay.answer(id, SILENT));
    return replied;
  }

  /** Chama `passed` depois de `ms` (também se o relógio falhar: o pedido não fica esperando para sempre). */
  private after(ms: number, passed: () => void): void {
    void this.clock.sleep(ms).then(passed, passed);
  }
}
