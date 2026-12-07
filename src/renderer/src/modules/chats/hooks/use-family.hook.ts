import { useMemo } from 'react';
import { familyOf } from '../../../../../shared/kernel/family';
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

/** As salas dos chats dados, com os membros de cada uma do mais antigo para o mais novo. */
function familiesOf(chats: readonly Chat[]): Families {
  const family = familyOf(chats);
  return {
    roots: family.roots,
    membersOf: (id) => family.membersOf(id).toSorted(byBirth),
  };
}

/** Os chats agrupados pela conversa que os abriu. */
export function useFamily(chats: readonly Chat[]): Families {
  return useMemo(() => familiesOf(chats), [chats]);
}
