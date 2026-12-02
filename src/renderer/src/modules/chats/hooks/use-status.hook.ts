import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Activity } from './use-activity.hook';
import { useFamily } from './use-family.hook';

/**
 * O que a conversa está fazendo, ela ou alguém que trabalha para ela, do que mais pede a pessoa ao
 * que menos: esperando uma aprovação, esperando uma resposta, trabalhando, abandonada, com a tarefa
 * concluída, terminada sem ser vista, ou terminada e vista.
 */
export type Status =
  'approval' | 'question' | 'working' | 'abandoned' | 'concluded' | 'unread' | 'read';

function statusOf(activity: Activity, chat: Chat, members: readonly Chat[]): Status {
  const ids = [chat, ...members].map((one) => one.id);
  const any = (list: readonly string[]): boolean => ids.some((id) => list.includes(id));
  if (any(activity.approving)) return 'approval';
  if (any(activity.asking)) return 'question';
  if (any(activity.working)) return 'working';
  if (chat.abandonedAt !== undefined) return 'abandoned';
  if (chat.concludedAt !== undefined) return 'concluded';
  if (any(activity.unread)) return 'unread';
  return 'read';
}

/**
 * O estado de cada conversa (com os chats delegados a partir dela), pelo que os chats estão fazendo:
 * o mesmo na barra lateral e na aba do chat.
 */
export function useStatus(activity: Activity, chats: readonly Chat[]): (chat: Chat) => Status {
  const family = useFamily(chats);
  return (chat) => statusOf(activity, chat, family.membersOf(chat.id));
}
