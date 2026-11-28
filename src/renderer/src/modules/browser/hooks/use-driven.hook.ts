import { useEffect, useRef } from 'react';

/** De quanto em quanto tempo o navegador é relido para ver se um agente começou a mexer nele. */
const POLL_MS = 1000;

/**
 * Avisa quando um agente mexe no navegador embutido de um jeito que se vê (abre uma aba, navega,
 * clica): o contador do navegador sobe. O que já tinha acontecido antes de a tela abrir não conta.
 */
export function useDriven(onDriven: () => void, poll = POLL_MS): void {
  const callback = useRef(onDriven);
  useEffect(() => {
    callback.current = onDriven;
  });
  useEffect(() => {
    let seen: number | undefined;
    const check = (): void =>
      void window.verbo.browser.state({}).then((read) => {
        if (!read.ok) return;
        if (seen !== undefined && read.value.driven > seen) callback.current();
        seen = read.value.driven;
      });
    check();
    const timer = setInterval(check, poll);
    return () => clearInterval(timer);
  }, [poll]);
}
