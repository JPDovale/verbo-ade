import { useMemo } from 'react';
import type { Chat } from '../../../../../shared/schemas/chat.schema';

/**
 * Os chats em salas: um agente e, junto dele, os chats das tarefas que ele delegou (e os dos agentes
 * que esses chamaram). O chat com o provedor, sem agente, não junta os agentes que ele chama: cada
 * um começa a própria sala. Os subagentes juntam-se sempre a quem os chamou, agente ou não.
 */
export interface Families {
  /** Os chats que aparecem sozinhos: os que nenhum agente delegou (ou com quem delegou apagado). */
  readonly roots: readonly Chat[];
  /** Os chats delegados a partir deste agente, em qualquer nível, do mais antigo para o mais novo. */
  readonly membersOf: (id: string) => readonly Chat[];
}

/** Os mais antigos primeiro (a ordem em que entraram na conversa). */
function byBirth(one: Chat, other: Chat): number {
  return one.createdAt.localeCompare(other.createdAt);
}

/** As salas dos chats dados. */
function familiesOf(chats: readonly Chat[]): Families {
  const leaders = new Set(chats.flatMap((chat) => (chat.subject ? [chat.id] : [])));
  const present = new Set(chats.map((chat) => chat.id));
  /** Com quem o chat fica: quem chamou o subagente, ou o agente que delegou a tarefa. */
  const upOf = (chat: Chat): string | undefined => {
    const caller = chat.subagent?.caller;
    if (caller !== undefined) return present.has(caller) ? caller : undefined;
    return chat.parent !== undefined && leaders.has(chat.parent) ? chat.parent : undefined;
  };
  const joins = (chat: Chat): boolean => upOf(chat) !== undefined;
  const children = new Map<string, Chat[]>();
  for (const chat of chats) {
    const up = upOf(chat);
    if (up === undefined) continue;
    children.set(up, [...(children.get(up) ?? []), chat]);
  }
  return {
    roots: chats.filter((chat) => !joins(chat)),
    membersOf: (id) => {
      const seen = new Set([id]);
      const members: Chat[] = [];
      const queue = [id];
      for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
        for (const child of children.get(next) ?? []) {
          if (seen.has(child.id)) continue;
          seen.add(child.id);
          members.push(child);
          queue.push(child.id);
        }
      }
      return members.toSorted(byBirth);
    },
  };
}

/** Os chats agrupados pela conversa que os abriu. */
export function useFamily(chats: readonly Chat[]): Families {
  return useMemo(() => familiesOf(chats), [chats]);
}
