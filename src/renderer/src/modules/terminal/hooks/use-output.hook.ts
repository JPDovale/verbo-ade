import { useCallback } from 'react';

/** Onde a saída é escrita (a tela de terminal). */
export interface Screen {
  readonly write: (data: string) => void;
  readonly reset: () => void;
}

/** De que saída se trata: a da aplicação de um sandbox ou a de uma execução de testes. */
export type Source = { readonly sandbox: string } | { readonly run: string };

/** De quanto em quanto tempo a saída da aplicação é relida. */
const POLL_MS = 1000;

/** O que basta do fim do que já foi escrito para achar o ponto de continuação. */
const OVERLAP = 400;

/**
 * O que de `text` ainda não foi escrito, dado o que já foi (`seen`); `undefined` quando não é a
 * continuação dele. A saída guardada é só o fim: o começo vai embora sem ela recomeçar.
 */
function newOf(seen: string, text: string): string | undefined {
  if (seen === '' || text.startsWith(seen)) return text.slice(seen.length);
  const end = seen.slice(-OVERLAP);
  const at = text.lastIndexOf(end);
  return at < 0 ? undefined : text.slice(at + end.length);
}

/**
 * A saída da aplicação de um sandbox, ou de uma execução de testes, ligada a uma tela, com as cores,
 * relida a cada `poll` milissegundos: o que é novo é acrescentado; se ela recomeçou, a tela é refeita.
 */
export function useOutput(source: Source, poll = POLL_MS): (screen: Screen) => () => void {
  // Em texto, para a tela só religar quando a fonte muda de verdade.
  const sandbox = 'sandbox' in source ? source.sandbox : undefined;
  const run = 'run' in source ? source.run : undefined;
  return useCallback(
    (screen) => {
      const seen = { text: '' };
      const ask = () =>
        sandbox === undefined
          ? window.verbo.tests.log({ id: run ?? '', colored: true })
          : window.verbo.sandboxes.log({ id: sandbox, colored: true });
      const read = (): void =>
        void ask().then((log) => {
          if (!log.ok || log.value.text === seen.text) return;
          const { text } = log.value;
          const added = newOf(seen.text, text);
          if (added === undefined) screen.reset();
          screen.write((added ?? text).replace(/\r?\n/g, '\r\n'));
          seen.text = text;
        });
      read();
      const timer = setInterval(read, poll);
      return () => clearInterval(timer);
    },
    [sandbox, run, poll],
  );
}
