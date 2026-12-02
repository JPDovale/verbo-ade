import { useCallback, useEffect, useState } from 'react';
import type { SandboxContainer } from '../../../../../shared/schemas/sandbox.schema';

/** De quanto em quanto tempo os containers são relidos (quais estão no ar). */
const POLL_MS = 5000;

/** Os serviços dos composes de um sandbox e o que dá para fazer com eles. */
export interface Containers {
  readonly containers: readonly SandboxContainer[];
  /** Marca ou desmarca um serviço para a próxima subida (não liga nem desliga nada agora). */
  readonly choose: (name: string, chosen: boolean) => Promise<void>;
  /** Para só o container do serviço (a aplicação e os outros continuam). */
  readonly halt: (name: string) => Promise<void>;
}

/**
 * Os serviços dos composes de um sandbox: os marcados para a próxima subida, os que sobem por
 * dependência e os no ar agora, relidos a cada `poll` milissegundos (5 s) enquanto quem mostra
 * estiver na tela. Marcar já aparece marcado; uma leitura que falha deixa a anterior.
 */
export function useContainers(id: string, poll = POLL_MS): Containers {
  const [containers, setContainers] = useState<readonly SandboxContainer[]>([]);
  const read = useCallback(
    () =>
      window.verbo.sandboxes.containers({ id }).then((answer) => {
        if (answer.ok) setContainers(answer.value.containers);
      }),
    [id],
  );
  useEffect(() => {
    void read();
    const timer = setInterval(() => void read(), poll);
    return () => clearInterval(timer);
  }, [read, poll]);
  const choose = async (name: string, chosen: boolean): Promise<void> => {
    const next = containers.map((one) => (one.name === name ? { ...one, chosen } : one));
    setContainers(next);
    await window.verbo.sandboxes.select({
      id,
      services: next.filter((one) => one.chosen).map((one) => one.name),
    });
    await read();
  };
  const halt = async (name: string): Promise<void> => {
    await window.verbo.sandboxes.halt({ id, services: [name] });
    await read();
  };
  return { containers, choose, halt };
}
