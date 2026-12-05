import { chatsEvents, type chatsContract } from '../../../../../shared/contracts/chats.contract';
import { metricsEvents } from '../../../../../shared/contracts/metrics.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

/**
 * O estado de uma conversa como o servidor o apura (com os chats que trabalham para ela): o que ela
 * faz, do que mais pede a pessoa ao que menos (esperando uma aprovação, uma resposta, trabalhando,
 * abandonada, concluída, terminada sem ser vista, vista), se alguém dela trabalha ou espera, por que
 * não dá para arquivá-la agora e quando foi a última mensagem.
 */
export type ChatStatus = OutputOf<typeof chatsContract.statuses>['chats'][number];

export type Status = ChatStatus['status'];

/** O estado de cada conversa (um chat que o servidor ainda não contou está parado e visto). */
export type StatusOf = (chat: Chat) => ChatStatus;

type Known = ReadonlyMap<string, ChatStatus>;

const KEY = 'chats/statuses';

const RESOURCE: Resource<Known> = {
  load: (current) =>
    window.verbo.chats
      .statuses({})
      .then((result) =>
        result.ok
          ? new Map(result.value.chats.map((status) => [status.id, status]))
          : (current ?? new Map()),
      ),
  watch: [{ channel: chatsEvents.changed.channel }, { channel: metricsEvents.changed.channel }],
  same: (one, other) => JSON.stringify([...one]) === JSON.stringify([...other]),
};

/**
 * O estado de cada conversa, lido do servidor e relido a cada `chats:changed` (um turno começa ou
 * acaba, um pedido chega ou é respondido) e `metrics:changed` (um PR muda): o mesmo na barra
 * lateral e na aba do chat, e o mesmo para um cliente remoto.
 */
export function useStatus(): StatusOf {
  const known = useResources([KEY], () => RESOURCE).values.get(KEY);
  return (chat) =>
    known?.get(chat.id) ?? {
      id: chat.id,
      status: 'read',
      busy: false,
      blocked: null,
      lastAt: chat.lastAt ?? chat.createdAt,
    };
}
