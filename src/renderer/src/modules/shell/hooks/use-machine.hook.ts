import { useCallback, useEffect, useRef, useState } from 'react';
import type { MachineUsage } from '../../../../../shared/schemas/machine.schema';
import { useSample } from '../../../shared/hooks/use-sample.hook';

/** De quanto em quanto tempo o uso da máquina é lido de novo, em milissegundos. */
const EVERY = 2000;

/**
 * O quanto a máquina gasta de CPU e de memória, ao vivo: uma medida de fora do app (sem evento),
 * amostrada ao abrir e de novo a cada dois segundos enquanto a janela está à vista (minimizada ou
 * escondida, não lê; ao voltar, lê na hora). Nada enquanto a primeira leitura não chega; uma leitura
 * que falha deixa a anterior.
 */
export function useMachine(every = EVERY): MachineUsage | null {
  const [usage, setUsage] = useState<MachineUsage | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const read = useCallback(() => {
    void window.verbo.machine.usage({}).then((result) => {
      if (live.current && result.ok) setUsage(result.value);
    });
  }, []);
  useSample(read, every);
  return usage;
}
