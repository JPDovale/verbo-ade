import { useEffect, useState } from 'react';
import type { chatsContract } from '../../../../../shared/contracts/chats.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';

/** O que os chats estão fazendo: os que respondem, os que esperam a pessoa e os não lidos. */
export type Activity = OutputOf<typeof chatsContract.activity>;

/** De quanto em quanto tempo a atividade dos chats é relida. */
const POLL_MS = 1000;

const NOTHING: Activity = { working: [], asking: [], approving: [], unread: [] };

/** A mesma atividade (as mesmas listas, na mesma ordem). */
function same(one: Activity, other: Activity): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

/**
 * O que os chats estão fazendo agora, relido a cada `poll` milissegundos (um turno pode estar rodando
 * numa janela fechada): os que respondem, os que esperam uma aprovação e os que terminaram sem a
 * pessoa ver.
 */
export function useActivity(poll = POLL_MS): Activity {
  const [activity, setActivity] = useState<Activity>(NOTHING);
  useEffect(() => {
    const read = (): void =>
      void window.verbo.chats.activity({}).then((result) => {
        if (result.ok)
          setActivity((current) => (same(current, result.value) ? current : result.value));
      });
    read();
    const timer = setInterval(read, poll);
    return () => clearInterval(timer);
  }, [poll]);
  return activity;
}
