import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Library } from './use-library.hook';
import type { StatusOf } from './use-status.hook';
import { useWording } from './use-wording.hook';

/**
 * A tarefa de uma conversa como a barra a vê: se foi abandonada, arquivada ou concluída, por que não
 * dá para arquivá-la agora (nenhum motivo: dá) e como mudar cada uma, ou apagá-la. Concluir só existe
 * na conversa da pessoa que itera numa worktree.
 */
export interface Task {
  readonly abandoned: boolean;
  readonly archived: boolean;
  readonly concluded: boolean;
  /** Se a conversa ou alguém dela trabalha ou espera a pessoa agora. */
  readonly busy: boolean;
  readonly blocked: string | undefined;
  readonly onAbandon: (abandoned: boolean) => void;
  readonly onArchive: (archived: boolean) => void;
  /** Marca (ou desmarca) a tarefa de iteração como concluída; fora de uma iteração, nenhum. */
  readonly onConclude: ((concluded: boolean) => void) | undefined;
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

/** Apaga os delegados (do mais novo ao mais velho, para nenhum ficar solto) e depois a conversa. */
async function removeAll(library: Library, chat: Chat, members: readonly Chat[]): Promise<void> {
  for (const member of members.toReversed()) await library.remove(member.id);
  await library.remove(chat.id);
}

/**
 * A tarefa de cada conversa (com os chats que ela delegou), lida da lista, que relê depois de cada
 * mudança. O servidor diz se ela pode ser arquivada (não enquanto ela ou alguém dela trabalha ou
 * espera a pessoa, nem com um PR aberto, ainda sem merge); aqui só se diz o motivo. Arquivada ou
 * apagada, as abas dela (a do chat e as dos delegados) se fecham. A mesma no cabeçalho da janela e
 * no menu da barra.
 */
export function useTask({
  statusOf,
  library,
  closeChats,
}: TaskSource): (chat: Chat, members: readonly Chat[]) => Task {
  const wording = useWording();
  const iterating = library.state.status === 'ready' ? library.state.iterating : [];
  const reasons = { busy: wording.archiveBusy, 'open-pull': wording.archiveOpenPull } as const;
  return (chat, members) => {
    const ids = [chat.id, ...members.map((member) => member.id)];
    const { busy, blocked: why } = statusOf(chat);
    const blocked = why === null ? undefined : reasons[why];
    return {
      abandoned: chat.abandonedAt !== undefined,
      archived: chat.archivedAt !== undefined,
      concluded: chat.concludedAt !== undefined,
      busy,
      blocked,
      onAbandon: (abandoned) => void library.abandon(chat.id, abandoned),
      onArchive: (archived) =>
        void library.archive(chat.id, archived).then((failure) => {
          if (archived && !failure) closeChats(ids);
        }),
      onConclude: iterating.includes(chat.id)
        ? (concluded) => void library.conclude(chat.id, concluded)
        : undefined,
      onRemove: () => {
        closeChats(ids);
        void removeAll(library, chat, members);
      },
    };
  };
}
