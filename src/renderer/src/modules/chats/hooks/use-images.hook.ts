import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';

/** Uma imagem de uma conversa: o chat em cuja pasta ela está e o caminho dela. */
export interface SessionImage {
  readonly chat: string;
  readonly path: string;
}

/** O que se lê de cada conversa: o chat e o que foi gravado nele. */
interface History {
  readonly chat: { readonly id: string };
  readonly events: readonly ChatEvent[];
}

/** Uma imagem do texto que mora na pasta do chat. */
const IN_TEXT = /!\[[^\]]*\]\((attachments\/[\w.-]+)\)/g;

/** Os caminhos das imagens de um evento: as anexadas, a produzida ou as que o texto mostra. */
function pathsOf(event: ChatEvent): readonly string[] {
  if (event.type === 'user') return event.images;
  if (event.type === 'image') return [event.path];
  if (event.type !== 'text') return [];
  return [...event.text.matchAll(IN_TEXT)].flatMap(([, path]) => (path ? [path] : []));
}

/**
 * Todas as imagens das conversas dadas (um chat, ou todos os de uma sala), na ordem em que
 * apareceram, cada uma uma vez.
 */
export function useImages(histories: readonly History[]): readonly SessionImage[] {
  const found = histories
    .flatMap(({ chat, events }) =>
      events.flatMap((event) =>
        pathsOf(event).map((path) => ({ at: event.at, chat: chat.id, path })),
      ),
    )
    .toSorted((one, other) => one.at.localeCompare(other.at));
  const seen = new Map(found.map(({ chat, path }) => [`${chat}/${path}`, { chat, path }]));
  return [...seen.values()];
}
