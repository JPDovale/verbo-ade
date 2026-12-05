import { useEffect, useState } from 'react';
import type { CommandLane } from '../../../../../shared/schemas/command.schema';

/** De quanto em quanto tempo a fila é relida (os comandos andam sozinhos). */
const POLL_MS = 1500;

/**
 * A fila de comandos de um projeto (a raiz dele) agora, relida a cada `poll` milissegundos: o que
 * roda e o que espera. `undefined` enquanto não veio (ou quando não deu para ler).
 */
export function useLane(project: string, poll = POLL_MS): CommandLane | undefined {
  const [lane, setLane] = useState<CommandLane | undefined>();
  useEffect(() => {
    // Uma resposta que chega depois de trocar de projeto (ou de sair) não vale mais.
    let current = true;
    const read = (): void =>
      void window.verbo.commands.state({ project }).then((state) => {
        if (!current) return;
        const next = state.ok ? state.value : undefined;
        setLane((shown) => (JSON.stringify(shown) === JSON.stringify(next) ? shown : next));
      });
    read();
    const timer = setInterval(read, poll);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [project, poll]);
  return lane;
}
