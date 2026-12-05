import { useEffect } from 'react';

/**
 * A amostragem do que não é estado do app e por isso não tem evento: uma medida do mundo de fora (o
 * uso da máquina, dos containers, da cota de uma conta). Chama `sample` ao ligar (e quando ele muda:
 * passe-o estável, com `useCallback`), a cada `every` milissegundos enquanto a janela está à mostra e
 * quando ela volta a ficar (à mostra ou em foco). É o único lugar dos hooks com relógio (VERBO-S028):
 * o que é estado do app chega pelos eventos do servidor.
 */
export function useSample(sample: () => void, every: number, enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    const tick = (): void => {
      if (document.visibilityState !== 'hidden') sample();
    };
    tick();
    const timer = setInterval(tick, every);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [sample, every, enabled]);
}
