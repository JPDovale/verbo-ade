import { useEffect, useState } from 'react';

/** De quanto em quanto tempo a saída é relida enquanto a execução roda. */
const POLL_MS = 1500;

/**
 * A saída de uma execução de testes: relida a cada `poll` milissegundos enquanto ela anda
 * (`live`), lida uma vez quando já terminou.
 */
export function useTestLog(id: string, live: boolean, poll = POLL_MS): string {
  const [text, setText] = useState('');
  useEffect(() => {
    const read = (): void =>
      void window.verbo.tests.log({ id }).then((log) => {
        if (log.ok) setText(log.value.text);
      });
    read();
    const timer = live ? setInterval(read, poll) : undefined;
    return () => clearInterval(timer);
  }, [id, live, poll]);
  return text;
}
