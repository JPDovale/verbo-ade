import { useCallback, useRef } from 'react';
import { chatsEvents } from '../../../../../shared/contracts/chats.contract';
import type { ChatPull } from '../../../../../shared/schemas/pull.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';
import { useSample } from '../../../shared/hooks/use-sample.hook';

/** De quanto em quanto tempo o PR é lido de novo enquanto aparece, em milissegundos. */
const EVERY = 60 * 1000;

function resourceOf(chat: string): Resource<ChatPull | null> {
  return {
    load: async (current) => {
      const result = await window.verbo.chats.pull({ id: chat }).catch(() => null);
      return result?.ok ? result.value.pull : (current ?? null);
    },
    watch: [{ channel: chatsEvents.changed.channel, when: (data) => data.id === chat }],
  };
}

/**
 * O pull request da branch do chat, lido agora no GitHub (nada fica gravado; `null` sem cópia, sem
 * PR ou sem conta que o veja). É lido quando aparece, de novo a cada minuto enquanto a janela está
 * à mostra e quando o chat muda (um turno acaba); uma leitura que falha deixa a de antes.
 */
export function usePull(chat: string, enabled = true): ChatPull | null {
  const key = `chats/pull/${chat}`;
  const { values, reload } = useResources(enabled ? [key] : [], () => resourceOf(chat));
  // A primeira amostra de um chat é a leitura que o recurso já faz ao aparecer: só as seguintes releem.
  const sampled = useRef<string>(undefined);
  const sample = useCallback(() => {
    if (sampled.current === key) void reload(key);
    sampled.current = key;
  }, [reload, key]);
  useSample(sample, EVERY, enabled);
  return values.get(key) ?? null;
}
