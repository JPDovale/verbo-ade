/** Um chat como a família o vê: o id, se ele é de um agente ou sala, quem o delegou e quem chamou o subagente. */
export interface Kin {
  readonly id: string;
  readonly subject?: unknown;
  readonly parent?: string | undefined;
  readonly subagent?: { readonly caller: string } | undefined;
}

/** Os chats agrupados pela conversa que os abriu. */
export interface Family<T extends Kin> {
  /** Os que aparecem sozinhos: os que nenhum agente delegou (ou com quem delegou apagado). */
  readonly roots: readonly T[];
  /** Os que trabalham para este, em qualquer nível, na ordem em que a busca os acha (os mais perto primeiro). */
  readonly membersOf: (id: string) => T[];
}

/**
 * As famílias dos chats dados: os subagentes ficam com quem os chamou, e os delegados com o agente que
 * delegou (o chat livre, sem agente, não junta os agentes que chama: cada um começa a própria família).
 */
export function familyOf<T extends Kin>(chats: readonly T[]): Family<T> {
  const leaders = new Set(chats.flatMap((chat) => (chat.subject ? [chat.id] : [])));
  const present = new Set(chats.map((chat) => chat.id));
  const upOf = (chat: T): string | undefined => {
    const caller = chat.subagent?.caller;
    if (caller !== undefined) return present.has(caller) ? caller : undefined;
    return chat.parent !== undefined && leaders.has(chat.parent) ? chat.parent : undefined;
  };
  const children = new Map<string, T[]>();
  for (const chat of chats) {
    const up = upOf(chat);
    if (up !== undefined) children.set(up, [...(children.get(up) ?? []), chat]);
  }
  return {
    roots: chats.filter((chat) => upOf(chat) === undefined),
    membersOf: (id) => {
      const seen = new Set([id]);
      const members: T[] = [];
      const queue = [id];
      for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
        for (const child of children.get(next) ?? []) {
          if (seen.has(child.id)) continue;
          seen.add(child.id);
          members.push(child);
          queue.push(child.id);
        }
      }
      return members;
    },
  };
}
