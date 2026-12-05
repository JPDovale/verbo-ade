import { useCallback } from 'react';
import { hostEvents } from '../../../../../shared/contracts/host.contract';
import { sandboxesEvents } from '../../../../../shared/contracts/sandboxes.contract';
import { testsEvents } from '../../../../../shared/contracts/tests.contract';
import type { Piece } from '../../../../../shared/kernel/cursor';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Result } from '../../../../../shared/kernel/result';

/** Onde a saída é escrita (a tela de terminal). */
export interface Screen {
  readonly write: (data: string) => void;
  readonly reset: () => void;
}

/** De que saída se trata: a da aplicação de um sandbox ou a de uma execução de testes. */
export type Source = { readonly sandbox: string } | { readonly run: string };

/** Lê a saída a partir de `from` (sem ele, o que há) e assina o aviso de que ela escreveu. */
interface Feed {
  readonly read: (from: number | undefined) => Promise<Result<Piece, AppError>>;
  readonly watch: (listener: () => void) => () => void;
}

function feedOf(sandbox: string | undefined, run: string): Feed {
  if (sandbox !== undefined)
    return {
      read: (from) =>
        window.verbo.sandboxes.log({
          id: sandbox,
          colored: true,
          ...(from === undefined ? {} : { from }),
        }),
      watch: (listener) =>
        window.verbo.on(sandboxesEvents.wrote.channel, (data) => {
          if (data.id === sandbox) listener();
        }),
    };
  return {
    read: (from) =>
      window.verbo.tests.log({ id: run, colored: true, ...(from === undefined ? {} : { from }) }),
    watch: (listener) => {
      const offs = [
        window.verbo.on(testsEvents.wrote.channel, (data) => {
          if (data.id === run) listener();
        }),
        window.verbo.on(testsEvents.changed.channel, (data) => {
          if (data.id === run) listener();
        }),
      ];
      return () => offs.forEach((off) => off());
    },
  };
}

/**
 * A saída da aplicação de um sandbox, ou de uma execução de testes, ligada a uma tela, com as cores:
 * lida ao ligar e, a cada aviso de que ela escreveu (ou de que a conexão voltou), só o que veio depois
 * do cursor, acrescentado na tela; um pedaço que não continua o que a tela tem (a saída recomeçou)
 * refaz a tela. Uma leitura por vez: avisos no meio dela viram mais uma, logo depois.
 */
export function useOutput(source: Source): (screen: Screen) => () => void {
  // Em texto, para a tela só religar quando a fonte muda de verdade.
  const sandbox = 'sandbox' in source ? source.sandbox : undefined;
  const run = 'run' in source ? source.run : '';
  return useCallback(
    (screen) => {
      const feed = feedOf(sandbox, run);
      const state: { cursor: number | undefined; reading: boolean; again: boolean; live: boolean } =
        {
          cursor: undefined,
          reading: false,
          again: false,
          live: true,
        };
      const read = async (): Promise<void> => {
        if (state.reading) {
          state.again = true;
          return;
        }
        state.reading = true;
        do {
          state.again = false;
          const log = await feed.read(state.cursor);
          if (!state.live) return;
          if (!log.ok) continue;
          const { text, start, next } = log.value;
          if (state.cursor !== undefined && start !== state.cursor) screen.reset();
          if (text !== '') screen.write(text.replace(/\r?\n/g, '\r\n'));
          state.cursor = next;
        } while (state.again && state.live);
        state.reading = false;
      };
      const offs = [
        feed.watch(() => void read()),
        window.verbo.on(hostEvents.restored.channel, () => void read()),
      ];
      void read();
      return () => {
        state.live = false;
        offs.forEach((off) => off());
      };
    },
    [sandbox, run],
  );
}
