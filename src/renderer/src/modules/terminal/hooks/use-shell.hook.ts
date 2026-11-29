import { useCallback, useEffect, useRef } from 'react';
import type { Screen } from './use-output.hook';
import { useWording } from './use-wording.hook';

export interface ShellLink {
  /** Liga a tela à saída da sessão, desde o começo. */
  readonly connect: (screen: Screen) => () => void;
  readonly write: (data: string) => void;
  readonly resize: (cols: number, rows: number) => void;
}

/**
 * Uma sessão de terminal ligada a uma tela: a saída chega por esperas longas (cada leitura responde
 * quando há algo novo), e o que se digita e o tamanho vão para o shell. Um `exit` sem erro chama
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
      const live = { on: true };
      const read = (from: number): void =>
        void window.verbo.terminals.read({ id, from }).then((chunk) => {
          if (!live.on) return;
          if (!chunk.ok) return screen.write(chunk.error.message);
          const { data, next, exited, code } = chunk.value;
          if (data !== '') screen.write(data);
          if (exited && code === 0 && done.current) return done.current();
          if (exited) return screen.write(`\r\n${ended(code)}\r\n`);
          read(next);
        });
      read(0);
      return () => {
        live.on = false;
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
