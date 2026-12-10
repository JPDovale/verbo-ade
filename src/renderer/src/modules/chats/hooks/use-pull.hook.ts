import { useCallback, useRef } from 'react';
import type { ChatPull } from '../../../../../shared/schemas/pull.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';
import { useSample } from '../../../shared/hooks/use-sample.hook';

/** De quanto em quanto tempo o PR é lido de novo enquanto aparece, em milissegundos. */
const EVERY = 60 * 1000;

/**
 * O PR do chat pela ponte, só com a janela à mostra: escondida, fica o que já se tem, e `owed` anota
 * que a leitura ficou devendo (a volta da janela a faz).
 */
function resourceOf(chat: string, owed: { current: boolean }): Resource<ChatPull | null> {
  return {
    load: async (current) => {
      if (document.visibilityState === 'hidden') {
        owed.current = true;
        return current ?? null;
      }
      owed.current = false;
      const result = await window.verbo.chats.pull({ id: chat }).catch(() => null);
      return result?.ok ? result.value.pull : (current ?? null);
    },
    watch: [],
  };
}

/**
 * O pull request da branch do chat, como o servidor o sabe (ele só consulta a hospedagem quando o PR
 * vence, pelo estado dele; `null` sem cópia, sem PR ou sem conta que o veja). É lido quando aparece
 * e de novo a cada minuto enquanto a janela está à mostra e quando ela volta a ficar; com a janela
 * escondida, nada é lido. Uma leitura que falha deixa a de antes.
 */
export function usePull(chat: string, enabled = true): ChatPull | null {
  const key = `chats/pull/${chat}`;
  const owed = useRef(false);
  const { values, reload } = useResources(enabled ? [key] : [], () => resourceOf(chat, owed));
  // A primeira amostra de um chat é a leitura que o recurso já faz ao aparecer: só as seguintes
  // releem, a não ser que ela tenha ficado devendo (a janela estava escondida).
  const sampled = useRef<string>(undefined);
  const sample = useCallback(() => {
    if (sampled.current === key || owed.current) void reload(key);
    sampled.current = key;
  }, [reload, key]);
  useSample(sample, EVERY, enabled);
  return values.get(key) ?? null;
}
