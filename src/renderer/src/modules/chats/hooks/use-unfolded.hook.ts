import { useSyncExternalStore } from 'react';
import { z } from 'zod';

/** Onde fica guardado, enquanto o app está aberto, quem a pessoa expandiu na barra (a lista dos ids). */
const KEY = 'verbo-ade.unfolded';

/** O aviso de que a pessoa expandiu ou recolheu a árvore de uma conversa. */
const CHANGED = 'verbo-ade:unfolded';

const IDS = z.array(z.string());

/** Os ids guardados: o que não é uma lista de ids (JSON quebrado, outro formato) conta como nada. */
function idsOf(saved: string | null): readonly string[] {
  if (saved === null) return [];
  try {
    const parsed = IDS.safeParse(JSON.parse(saved));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/**
 * Quais conversas a pessoa expandiu na barra para ver quem trabalha para elas: toda árvore começa
 * recolhida, e a expansão fica lembrada por conversa enquanto o app está aberto (desmontar a barra,
 * trocar de lugar ou recolhê-la não a perde; as várias barras, como a da busca, ficam em sincronia).
 */
export function useUnfolded(): {
  readonly unfolded: (id: string) => boolean;
  readonly toggle: (id: string) => void;
} {
  // O texto cru do storage: o mesmo enquanto ninguém muda, para a leitura não renderizar sem fim.
  const saved = useSyncExternalStore(
    (listen) => {
      window.addEventListener(CHANGED, listen);
      return () => window.removeEventListener(CHANGED, listen);
    },
    () => sessionStorage.getItem(KEY),
  );
  const ids = idsOf(saved);
  return {
    unfolded: (id) => ids.includes(id),
    toggle: (id) => {
      const now = idsOf(sessionStorage.getItem(KEY));
      const next = now.includes(id) ? now.filter((one) => one !== id) : [...now, id];
      sessionStorage.setItem(KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(CHANGED));
    },
  };
}
