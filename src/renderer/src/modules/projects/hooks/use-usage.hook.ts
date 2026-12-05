import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SandboxUsage } from '../../../../../shared/schemas/sandbox.schema';
import { useSample } from '../../../shared/hooks/use-sample.hook';

/** De quanto em quanto tempo o consumo é relido (nada fica gravado: só o de agora aparece). */
const POLL_MS = 5000;

/** O mesmo consumo (os mesmos números, na mesma ordem). */
function same(one: readonly SandboxUsage[], other: readonly SandboxUsage[]): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

/**
 * O quanto cada sandbox do projeto gasta agora (CPU e memória da aplicação e dos containers), uma
 * medida de fora do app (sem evento): amostrada a cada `poll` milissegundos (5 s) enquanto quem mostra
 * estiver na tela; pelo id do sandbox.
 * Sem projeto, nada é lido; uma leitura que falha deixa a anterior.
 */
export function useUsage(
  project: string | undefined,
  poll = POLL_MS,
): ReadonlyMap<string, SandboxUsage> {
  const [usage, setUsage] = useState<readonly SandboxUsage[]>([]);
  /** O projeto que a tela mostra agora: a resposta de um anterior chega e é jogada fora. */
  const shown = useRef(project);
  useEffect(() => {
    shown.current = project;
  }, [project]);
  const read = useCallback(() => {
    if (project === undefined) return;
    void window.verbo.sandboxes.usage({ project }).then((answer) => {
      if (shown.current !== project || !answer.ok) return;
      const next = answer.value.usage;
      setUsage((current) => (same(current, next) ? current : next));
    });
  }, [project]);
  useSample(read, poll, project !== undefined);
  return useMemo(() => new Map(usage.map((one) => [one.id, one])), [usage]);
}
