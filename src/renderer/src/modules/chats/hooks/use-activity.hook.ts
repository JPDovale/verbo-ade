import { chatsEvents } from '../../../../../shared/contracts/chats.contract';
import type { chatsContract } from '../../../../../shared/contracts/chats.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

/** O que os chats estão fazendo: os que respondem, os que esperam a pessoa e os não lidos. */
export type Activity = OutputOf<typeof chatsContract.activity>;

const NOTHING: Activity = { working: [], asking: [], approving: [], unread: [] };

/** A chave do recurso no store. */
const KEY = 'chats/activity';

const RESOURCE: Resource<Activity> = {
  load: (current) =>
    window.verbo.chats
      .activity({})
      .then((result) => (result.ok ? result.value : (current ?? NOTHING))),
  watch: [{ channel: chatsEvents.changed.channel }],
};

/**
 * O que os chats estão fazendo agora (um turno pode estar rodando numa janela fechada): os que
 * respondem, os que esperam uma aprovação e os que terminaram sem a pessoa ver. Relido a cada
 * `chats:changed` do servidor, e dividido com todos que o mostram.
 */
export function useActivity(): Activity {
  return useResources([KEY], () => RESOURCE).values.get(KEY) ?? NOTHING;
}
