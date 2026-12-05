import { useCallback, useEffect, useRef, useState } from 'react';
import type { sandboxesContract } from '../../../../../shared/contracts/sandboxes.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import { useSample } from '../../../shared/hooks/use-sample.hook';

/** O consumo somado dos sandboxes no ar: a CPU em porcentagem da máquina, a memória e a total. */
export type Spent = NonNullable<OutputOf<typeof sandboxesContract.spent>['spent']>;

/** De quanto em quanto tempo o consumo é relido (nada fica gravado: só o de agora aparece). */
const POLL_MS = 5000;

/**
 * O quanto os sandboxes do projeto no ar gastam juntos agora, somado pelo servidor: uma medida de
 * fora do app (sem evento), amostrada a cada `poll` milissegundos (5 s) enquanto quem mostra estiver
 * na tela. `null`: nada no ar, ou nada lido ainda; uma leitura que falha deixa a anterior.
 */
export function useSpent(project: string, poll = POLL_MS): Spent | null {
  const [spent, setSpent] = useState<Spent | null>(null);
  /** O projeto que a tela mostra agora: a resposta de um anterior chega e é jogada fora. */
  const shown = useRef(project);
  useEffect(() => {
    shown.current = project;
  }, [project]);
  const read = useCallback(() => {
    void window.verbo.sandboxes.spent({ project }).then((answer) => {
      if (shown.current !== project || !answer.ok) return;
      const next = answer.value.spent;
      setSpent((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
    });
  }, [project]);
  useSample(read, poll, true);
  return spent;
}
