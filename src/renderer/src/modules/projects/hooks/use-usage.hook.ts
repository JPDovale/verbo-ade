import { useEffect, useState } from 'react';
import type { SandboxUsage } from '../../../../../shared/schemas/sandbox.schema';

/** De quanto em quanto tempo o consumo é relido (nada fica gravado: só o de agora aparece). */
const POLL_MS = 5000;

/** O mesmo consumo (os mesmos números, na mesma ordem). */
function same(one: readonly SandboxUsage[], other: readonly SandboxUsage[]): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

/**
 * O quanto cada sandbox do projeto gasta agora (CPU e memória da aplicação e dos containers),
 * relido a cada `poll` milissegundos (5 s) enquanto quem mostra estiver na tela; pelo id do sandbox.
 * Sem projeto, nada é lido; uma leitura que falha deixa a anterior.
 */
export function useUsage(
  project: string | undefined,
  poll = POLL_MS,
): ReadonlyMap<string, SandboxUsage> {
  const [usage, setUsage] = useState<readonly SandboxUsage[]>([]);
  useEffect(() => {
    let alive = project !== undefined;
    const read = (): void => {
      if (project === undefined) return;
      void window.verbo.sandboxes.usage({ project }).then((answer) => {
        if (!alive || !answer.ok) return;
        const next = answer.value.usage;
        setUsage((current) => (same(current, next) ? current : next));
      });
    };
    read();
    const timer = alive ? setInterval(read, poll) : undefined;
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [project, poll]);
  return new Map(usage.map((one) => [one.id, one]));
}
