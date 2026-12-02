import { useCallback, useEffect, useRef, useState } from 'react';
import type { SandboxApp, SandboxContainer } from '../../../../../shared/schemas/sandbox.schema';

/** A última leitura, com o sandbox de que ela é (a de outro não aparece). */
interface Seen {
  readonly id: string;
  readonly containers: readonly SandboxContainer[];
  readonly apps: readonly SandboxApp[];
}

/** De quanto em quanto tempo os containers são relidos (quais estão no ar). */
const POLL_MS = 5000;

/** Os serviços dos composes de um sandbox e o que dá para fazer com eles. */
export interface Containers {
  readonly containers: readonly SandboxContainer[];
  /** As portas com comando próprio (um front, a API): as marcadas sobem na próxima subida. */
  readonly apps: readonly SandboxApp[];
  /** Marca ou desmarca uma porta com comando próprio para a próxima subida. */
  readonly chooseApp: (env: string, chosen: boolean) => Promise<void>;
  /** Marca ou desmarca um serviço para a próxima subida (não liga nem desliga nada agora). */
  readonly choose: (name: string, chosen: boolean) => Promise<void>;
  /** Para só o container do serviço (a aplicação e os outros continuam). */
  readonly halt: (name: string) => Promise<void>;
}

/**
 * Os serviços dos composes de um sandbox: os marcados para a próxima subida, os que sobem por
 * dependência e os no ar agora, relidos a cada `poll` milissegundos (5 s) enquanto quem mostra
 * estiver na tela. Outro sandbox começa sem nenhum (nada do anterior fica à vista). Marcar já
 * aparece marcado; uma leitura que falha deixa a anterior.
 */
export function useContainers(id: string, poll = POLL_MS): Containers {
  const [seen, setSeen] = useState<Seen>({ id, containers: [], apps: [] });
  const current: Seen = seen.id === id ? seen : { id, containers: [], apps: [] };
  const { containers, apps } = current;
  /** O sandbox que a tela mostra agora: a resposta de um anterior chega e é jogada fora. */
  const shown = useRef(id);
  useEffect(() => {
    shown.current = id;
  }, [id]);
  const read = useCallback(
    () =>
      window.verbo.sandboxes.containers({ id }).then((answer) => {
        if (answer.ok && shown.current === id) setSeen({ id, ...answer.value });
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
    setSeen({ ...current, containers: next });
    await window.verbo.sandboxes.select({
      id,
      services: next.filter((one) => one.chosen).map((one) => one.name),
    });
    await read();
  };
  const chooseApp = async (env: string, chosen: boolean): Promise<void> => {
    const next = apps.map((one) => (one.env === env ? { ...one, chosen } : one));
    setSeen({ ...current, apps: next });
    await window.verbo.sandboxes.select({
      id,
      apps: next.filter((one) => one.chosen).map((one) => one.env),
    });
    await read();
  };
  const halt = async (name: string): Promise<void> => {
    await window.verbo.sandboxes.halt({ id, services: [name] });
    await read();
  };
  return { containers, apps, choose, chooseApp, halt };
}
