import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Library } from './use-library.hook';
import type { StatusOf } from './use-status.hook';
import { useWording } from './use-wording.hook';

/**
 * A tarefa de uma conversa como a barra a vê: se foi arquivada, por que não dá para arquivá-la agora
 * (nenhum motivo: dá) e como arquivá-la (ou desarquivá-la), ou apagá-la.
 */
export interface Task {
  readonly archived: boolean;
  /** Se a conversa ou alguém dela trabalha ou espera a pessoa agora. */
  readonly busy: boolean;
  readonly blocked: string | undefined;
  readonly onArchive: (archived: boolean) => void;
  /** Fecha as abas e apaga a conversa e os delegados dela (os delegados primeiro). */
  readonly onRemove: () => void;
}

/** De onde vem a tarefa: o estado das conversas, os chats e como fechar as abas deles. */
interface TaskSource {
  readonly statusOf: StatusOf;
  readonly library: Library;
  /** Fecha as abas destes chats (arquivada ou apagada, a tarefa sai da tela). */
  readonly closeChats: (ids: readonly string[]) => void;
}

/**
 * Apaga os delegados (do mais novo ao mais velho, para nenhum ficar solto) e depois a conversa: todos
 * pedidos já, para a tarefa inteira sair da lista na hora; a lista os manda ao servidor um depois do
 * outro, nessa ordem.
 */
async function removeAll(library: Library, chat: Chat, members: readonly Chat[]): Promise<void> {
  await Promise.all([...members.toReversed(), chat].map((one) => library.remove(one.id)));
}

/**
 * A tarefa de cada conversa (com os chats que ela delegou), lida da lista, que muda na hora a cada
 * pedido e relê depois da resposta. O servidor diz se ela pode ser arquivada (não enquanto ela ou alguém dela trabalha ou
 * espera a pessoa); aqui só se diz o motivo. Arquivada ou
 * apagada, as abas dela (a do chat e as dos delegados) se fecham. A mesma no cabeçalho da janela e
 * no menu da barra.
 */
export function useTask({
  statusOf,
  library,
  closeChats,
}: TaskSource): (chat: Chat, members: readonly Chat[]) => Task {
  const wording = useWording();
  const reasons = { busy: wording.archiveBusy } as const;
  return (chat, members) => {
    const ids = [chat.id, ...members.map((member) => member.id)];
    const { busy, blocked: why } = statusOf(chat);
    const blocked = why === null ? undefined : reasons[why];
    return {
      archived: chat.archivedAt !== undefined,
      busy,
      blocked,
      onArchive: (archived) =>
        void library.archive(chat.id, archived).then((failure) => {
          if (archived && !failure) closeChats(ids);
        }),
      onRemove: () => {
        closeChats(ids);
        void removeAll(library, chat, members);
      },
    };
  };
}
