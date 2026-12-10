import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type {
  Bounds,
  BrowserCommand,
  BrowserReply,
  BrowserState,
  Destination,
  TabId,
} from '../../../../shared/schemas/browser.schema';

/**
 * O navegador embutido: abas de páginas de verdade, na janela do app, que a pessoa usa na janela do
 * navegador e os agentes pilotam. As operações da pessoa devolvem o estado; um pedido de um agente
 * devolve o que contar ao modelo.
 */
export abstract class BrowserProvider {
  abstract state(): Result<BrowserState, AppError>;
  /** Uma aba nova da pessoa (num endereço, ou em branco), à mostra. */
  abstract open(url?: string): Result<BrowserState, AppError>;
  abstract select(tab: TabId): Result<BrowserState, AppError>;
  abstract close(tab: TabId): Result<BrowserState, AppError>;
  /** Leva uma aba a um endereço, ou anda no histórico dela. */
  abstract go(tab: TabId, to: Destination): Result<BrowserState, AppError>;
  /**
   * Onde a aba dada aparece na janela do app (não a ativa: a área é de um contexto, e a ativa pode ser
   * de outro); `null` na área ou na aba, ou uma aba que não existe, não mostram nada.
   */
  abstract place(bounds: Bounds | null, tab: TabId | null): Result<BrowserState, AppError>;
  /** Um pedido de um agente; o que dá errado na página também vira texto da resposta. */
  abstract perform(command: BrowserCommand): Promise<Result<BrowserReply, AppError>>;
  /** Chama `listener` a cada mudança das abas (abriu, navegou, carregou, mudou o título). */
  abstract watch(listener: () => void): Result<boolean, AppError>;
}
