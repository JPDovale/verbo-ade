import type { RemoteState } from '../../../../../shared/schemas/remote.schema';
import { useText } from '../../language/hooks/use-text.hook';

/** O ponto de estado de uma máquina: a cor e o que ela diz. */
interface Signal {
  readonly tone: 'positive' | 'pending' | 'danger';
  readonly label: string;
}

/** A cor de cada estado: conversando, tentando, ou fora (seja qual for o motivo). */
function toneOf(state: RemoteState): Signal['tone'] {
  if (state === 'connected') return 'positive';
  return state === 'connecting' ? 'pending' : 'danger';
}

/**
 * O sinal do estado de uma máquina, igual na faixa de contextos, na barra de status e nas
 * Configurações: verde conectada, pulsando enquanto tenta, vermelho fora, com o estado por extenso.
 */
export function useSignal(): (state: RemoteState) => Signal {
  const { machineStates } = useText();
  return (state) => ({ tone: toneOf(state), label: machineStates[state] });
}
