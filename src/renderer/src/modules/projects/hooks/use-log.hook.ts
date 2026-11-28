import { useEffect, useState } from 'react';

/** De quanto em quanto tempo a saída é relida. */
const POLL_MS = 1000;

/** O que a aplicação de um sandbox escreveu, relido a cada `poll` milissegundos. */
export function useLog(id: string, poll = POLL_MS): string {
  const [text, setText] = useState('');
  useEffect(() => {
    const read = (): void =>
      void window.verbo.sandboxes.log({ id }).then((log) => {
        if (log.ok) setText(log.value.text);
      });
    read();
    const timer = setInterval(read, poll);
    return () => clearInterval(timer);
  }, [id, poll]);
  return text;
}
