import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { useDraft, type DraftEditor } from '../../agents/hooks/use-draft.hook';
import type { Choices } from './use-choices.hook';
import type { Change, Conversation } from './use-conversation.hook';
import { useRetarget, type Opened } from './use-retarget.hook';

type Usage = Extract<ChatEvent, { type: 'usage' }>;

/** O chat aberto, para a caixa: os seletores dele e o último uso da janela de contexto. */
export interface Session {
  readonly editor: DraftEditor;
  readonly choices: Choices;
  readonly usage: Usage | undefined;
}

/** O chat aberto, quando o histórico dele chegou: o id, como ele roda e a conta dele nesta máquina. */
function loadedOf(opened: string | undefined, conversation: Conversation): Opened | undefined {
  const { state } = conversation;
  if (state.status !== 'ready' || state.history.chat.id !== opened) return undefined;
  const { chat, connection } = state.history;
  return { id: chat.id, runtime: chat.runtime, connection };
}

/** O último uso da janela de contexto (nenhum antes do primeiro turno). */
function usageOf(conversation: Conversation): Usage | undefined {
  if (conversation.state.status !== 'ready') return undefined;
  return conversation.state.history.events.findLast(
    (event): event is Usage => event.type === 'usage',
  );
}

/**
 * O chat aberto na caixa de mensagem: um rascunho próprio, que começa como o chat roda, a conta dele,
 * o uso da janela de contexto, e a troca que vai com a próxima mensagem (sem conta, nenhuma: não dá
 * para mandar).
 */
export function useSession(
  opened: string | undefined,
  conversation: Conversation,
  accounts: readonly Connection[] | undefined,
): { readonly session: Session | undefined; readonly change: Change | undefined } {
  const editor = useDraft(
    [],
    undefined,
    (accounts ?? []).map((connection) => connection.provider),
  );
  const loaded = loadedOf(opened, conversation);
  const choices = useRetarget(editor, accounts, loaded);
  const { runtime } = editor;
  const { account } = choices;
  return {
    session: loaded && { editor, choices, usage: usageOf(conversation) },
    change: runtime && account ? { runtime, connection: account } : undefined,
  };
}
