import type {
  BrowserAction,
  BrowserReply,
  TabId,
  TabOwner,
} from '../../../../shared/schemas/browser.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { Limits, RelayRepository } from '../repositories/relay.repository';

/** Quanto um pedido espera uma interface aparecer (ela pode estar voltando de uma queda). */
const GRACE_MS = 5_000;
/** Quanto um pedido espera a resposta do navegador (uma página lenta, uma captura). */
const REPLY_MS = 90_000;

/** Os tempos de um pedido: esperar na página soma o que ele pede esperar. */
function limitsOf(action: BrowserAction): Limits {
  const waited = action.kind === 'wait' ? (action.seconds ?? 30) * 1000 : 0;
  return { grace: GRACE_MS, reply: REPLY_MS + waited };
}

/**
 * Um pedido de um chat ao navegador embutido: vai à interface pelo revezamento e volta com a
 * resposta (ou com o motivo de ela não vir, que também é contado ao modelo).
 */
export class DriveService {
  constructor(
    private readonly relay: RelayRepository,
    private readonly clock: ClockProvider,
  ) {}

  execute(owner: TabOwner, tab: TabId | undefined, action: BrowserAction): Promise<BrowserReply> {
    const token = this.clock.token();
    const id = `${owner.chat}-${token.ok ? token.value : 'x'}`;
    return this.relay.send(
      { id, owner, ...(tab === undefined ? {} : { tab }), action },
      limitsOf(action),
    );
  }
}
