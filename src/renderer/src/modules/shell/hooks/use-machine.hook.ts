import { useEffect, useState } from 'react';
import type { MachineUsage } from '../../../../../shared/schemas/machine.schema';

/** De quanto em quanto tempo o uso da máquina é lido de novo, em milissegundos. */
const EVERY = 2000;

/**
 * O quanto a máquina gasta de CPU e de memória, ao vivo: lido ao abrir e de novo a cada dois
 * segundos enquanto a janela está à vista (minimizada ou escondida, não lê; ao voltar, lê na hora).
 * Nada enquanto a primeira leitura não chega; uma leitura que falha deixa a anterior.
 */
export function useMachine(every = EVERY): MachineUsage | null {
  const [usage, setUsage] = useState<MachineUsage | null>(null);
  useEffect(() => {
    let live = true;
    const read = (): void => {
      if (document.visibilityState === 'hidden') return;
      void window.verbo.machine.usage({}).then((result) => {
        if (live && result.ok) setUsage(result.value);
      });
    };
    read();
    const timer = setInterval(read, every);
    document.addEventListener('visibilitychange', read);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', read);
    };
  }, [every]);
  return usage;
}
