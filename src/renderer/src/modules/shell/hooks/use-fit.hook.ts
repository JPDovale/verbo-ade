import { useCallback, useLayoutEffect, useReducer } from 'react';
import { fitReducer, type FitState, type Step } from '../reducers/fit.reducer';

export type { Step } from '../reducers/fit.reducer';

/** Antes de medir: tudo à mostra. */
const UNMEASURED: FitState = { step: 'full', room: 0, machines: 0, widths: {} };

export interface Fitting {
  /** O passo de agora: o que os quadros mostram. */
  readonly step: Step;
  /** Para a área que mede: a largura que há e a natural dos quadros no passo de agora. */
  readonly onFit: (room: number, width: number) => void;
}

/**
 * O encolhimento dos quadros das máquinas na barra de status (o estado mora no `fitReducer`): cada
 * lista nova de máquinas esquece as larguras medidas (antes de a tela mostrar), e cada medida da área
 * diz o passo.
 */
export function useFit(machines: readonly unknown[] | undefined): Fitting {
  const [fit, dispatch] = useReducer(fitReducer, UNMEASURED);
  useLayoutEffect(() => {
    dispatch({ type: 'machines', count: machines?.length ?? 0 });
  }, [machines]);
  const onFit = useCallback((room: number, width: number) => {
    dispatch({ type: 'measured', room, width });
  }, []);
  return { step: fit.step, onFit };
}
