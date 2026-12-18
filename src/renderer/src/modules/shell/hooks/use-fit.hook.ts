import { useCallback, useLayoutEffect, useReducer } from 'react';
import type { Machine } from '../../machines/hooks/use-fleet.hook';
import { fitReducer, type FitState, type Step } from '../reducers/fit.reducer';

export type { Step } from '../reducers/fit.reducer';

/** Antes de medir: tudo à mostra. */
const UNMEASURED: FitState = { step: 'full', room: 0, machines: [], widths: {} };

export interface Fitting {
  /** O passo de agora: o que os quadros mostram. */
  readonly step: Step;
  /** Para a área que mede: a largura que há e a natural dos quadros no passo de agora. */
  readonly onFit: (room: number, width: number) => void;
}

/**
 * O encolhimento dos quadros das máquinas na barra de status (o estado mora no `fitReducer`): só uma
 * lista com outras máquinas ou outros nomes (uma a mais, a menos, renomeada, em outro lugar) esquece as
 * larguras medidas (antes de a tela mostrar); a leitura nova das mesmas máquinas (a conexão, a
 * sincronização da versão, o foco) mantém o passo. Cada medida da área diz o passo. Quem o chama não
 * remonta (a casca): a barra que nasce de novo, na troca de máquina, já nasce no passo de antes.
 */
export function useFit(machines: readonly Pick<Machine, 'id' | 'name'>[] | undefined): Fitting {
  const [fit, dispatch] = useReducer(fitReducer, UNMEASURED);
  useLayoutEffect(() => {
    dispatch({
      type: 'machines',
      machines: (machines ?? []).map(({ id, name }) => ({ id, name })),
    });
  }, [machines]);
  const onFit = useCallback((room: number, width: number) => {
    dispatch({ type: 'measured', room, width });
  }, []);
  return { step: fit.step, onFit };
}
