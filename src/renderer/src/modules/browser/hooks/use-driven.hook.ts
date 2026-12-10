import { useEffect, useRef } from 'react';
import { browserEvents } from '../../../../../shared/contracts/browser.contract';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

/** A chave do recurso no store. */
const KEY = 'browser/driven';

/** O contador do navegador e o chat dono da aba ativa. */
interface Driven {
  readonly driven: number;
  readonly chat: string | null;
}

/** O contador e o dono da aba ativa (`null`: não deu para ler), relidos a cada `browser:changed`. */
const RESOURCE: Resource<Driven | null> = {
  load: () =>
    window.verbo.browser.state({}).then((read) => {
      if (!read.ok) return null;
      const { tabs, active, driven } = read.value;
      return { driven, chat: tabs.find((tab) => tab.id === active)?.owner?.chat ?? null };
    }),
  watch: [{ channel: browserEvents.changed.channel }],
};

/**
 * Avisa quando um agente mexe no navegador embutido de um jeito que se vê (abre uma aba, navega,
 * clica): o contador do navegador sobe, e o aviso leva o chat dono da aba ativa (`null`, sem dono).
 * O que já tinha acontecido antes de a tela abrir não conta.
 */
export function useDriven(onDriven: (chat: string | null) => void): void {
  const callback = useRef(onDriven);
  useEffect(() => {
    callback.current = onDriven;
  });
  const read = useResources([KEY], () => RESOURCE).values.get(KEY);
  const driven = read?.driven;
  const chat = read?.chat ?? null;
  const seen = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (driven === undefined) return;
    if (seen.current !== undefined && driven > seen.current) callback.current(chat);
    seen.current = driven;
  }, [driven, chat]);
}
