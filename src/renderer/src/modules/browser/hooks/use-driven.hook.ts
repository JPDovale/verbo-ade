import { useEffect, useRef } from 'react';
import { browserEvents } from '../../../../../shared/contracts/browser.contract';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

/** A chave do recurso no store. */
const KEY = 'browser/driven';

/** O contador do navegador (`null`: não deu para ler), relido a cada `browser:changed`. */
const RESOURCE: Resource<number | null> = {
  load: () => window.verbo.browser.state({}).then((read) => (read.ok ? read.value.driven : null)),
  watch: [{ channel: browserEvents.changed.channel }],
};

/**
 * Avisa quando um agente mexe no navegador embutido de um jeito que se vê (abre uma aba, navega,
 * clica): o contador do navegador sobe. O que já tinha acontecido antes de a tela abrir não conta.
 */
export function useDriven(onDriven: () => void): void {
  const callback = useRef(onDriven);
  useEffect(() => {
    callback.current = onDriven;
  });
  const driven = useResources([KEY], () => RESOURCE).values.get(KEY);
  const seen = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (driven === undefined || driven === null) return;
    if (seen.current !== undefined && driven > seen.current) callback.current();
    seen.current = driven;
  }, [driven]);
}
