import { useCallback, useEffect, useRef } from 'react';
import { hostEvents } from '../../../../../shared/contracts/host.contract';
import { terminalsEvents } from '../../../../../shared/contracts/terminals.contract';
import type { Screen } from './use-output.hook';
import { useWording } from './use-wording.hook';

export interface ShellLink {
  /** Liga a tela à saída da sessão, desde o começo. */
  readonly connect: (screen: Screen) => () => void;
  readonly write: (data: string) => void;
  readonly resize: (cols: number, rows: number) => void;
}

/**
 * Uma sessão de terminal ligada a uma tela: a saída é lida ao ligar e a cada `terminals:wrote` da
 * sessão (ou quando a conexão volta), a partir de onde a tela parou, uma leitura por vez; o que se
 * digita e o tamanho vão para o shell. Um `exit` sem erro chama
 * `onDone`; com erro, a tela diz com que código ele saiu.
 */
export function useShell(id: string, onDone?: () => void): ShellLink {
  const wording = useWording();
  const { ended } = wording;
  // Guardado à parte: trocar de função não religa a tela.
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const connect = useCallback(
    (screen: Screen) => {
      const state = { cursor: 0, reading: false, again: false, live: true };
      const finish = (code: number | null): void => {
        state.live = false;
        if (code === 0 && done.current) return done.current();
        screen.write(`\r\n${ended(code)}\r\n`);
      };
      const read = async (): Promise<void> => {
        if (state.reading) {
          state.again = true;
          return;
        }
        state.reading = true;
        do {
          state.again = false;
          const chunk = await window.verbo.terminals.read({ id, from: state.cursor });
          if (!state.live) return;
          if (!chunk.ok) {
            screen.write(chunk.error.message);
            break;
          }
          const { data, next, exited, code } = chunk.value;
          if (data !== '') screen.write(data);
          state.cursor = next;
          if (exited) return finish(code);
        } while (state.again && state.live);
        state.reading = false;
      };
      const offs = [
        window.verbo.on(terminalsEvents.wrote.channel, (data) => {
          if (data.id === id) void read();
        }),
        window.verbo.on(hostEvents.restored.channel, () => void read()),
      ];
      void read();
      return () => {
        state.live = false;
        offs.forEach((off) => off());
      };
    },
    [id, ended],
  );
  return {
    connect,
    write: (data) => void window.verbo.terminals.write({ id, data }),
    resize: (cols, rows) => void window.verbo.terminals.resize({ id, cols, rows }),
  };
}
