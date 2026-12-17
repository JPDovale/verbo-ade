import { useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Result } from '../../../../../shared/kernel/result';

export interface Remotes {
  /** A máquina com uma ação em andamento (reconectando, saindo da lista). */
  readonly busy: string | undefined;
  /** Por que a última ação não deu. */
  readonly error: string | undefined;
  /** Tenta de novo, agora, a conexão com uma máquina remota. */
  readonly reconnect: (machine: string) => void;
  /** Tira uma máquina remota da lista (o servidor de lá segue rodando). */
  readonly remove: (machine: string) => void;
  /** Pede de novo, agora, que o servidor de uma remota fique na versão deste app. */
  readonly align: (machine: string) => void;
}

/**
 * As ações sobre uma máquina remota já ligada: reconectar, tirar da lista e pedir de novo a versão
 * deste app ao servidor de lá. Uma por vez; no fim, `onChanged` relê as máquinas (o aviso do
 * servidor também relê, mas a resposta chega antes).
 */
export function useRemotes(onChanged: () => void): Remotes {
  const [busy, setBusy] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();
  const run = (machine: string, action: Promise<Result<unknown, AppError>>): void => {
    setBusy(machine);
    setError(undefined);
    void action.then((done) => {
      setBusy(undefined);
      setError(done.ok ? undefined : done.error.message);
      onChanged();
    });
  };
  return {
    busy,
    error,
    reconnect: (machine) => run(machine, window.verbo.remotes.reconnect({ machine })),
    remove: (machine) => run(machine, window.verbo.remotes.remove({ id: machine })),
    align: (machine) => run(machine, window.verbo.remotes.align({ machine })),
  };
}
