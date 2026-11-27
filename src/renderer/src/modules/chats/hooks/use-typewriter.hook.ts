import { useEffect, useState } from 'react';

/** Quantos caracteres aparecem por quadro: mais quando há muito atrasado, nunca menos de dois. */
function stepOf(backlog: number): number {
  return Math.max(2, Math.ceil(backlog / 12));
}

/**
 * O texto aparecendo aos poucos, quadro a quadro, como no terminal do Claude Code e do Codex: quando
 * chega mais texto, ele continua de onde estava (acelerando se ficou para trás); quando o texto é
 * outro (não continua o que já apareceu), recomeça do zero.
 */
export function useTypewriter(text: string): string {
  const [shown, setShown] = useState('');
  const current = text.startsWith(shown) ? shown : '';
  useEffect(() => {
    if (current.length >= text.length) return;
    const frame = requestAnimationFrame(() =>
      setShown(text.slice(0, current.length + stepOf(text.length - current.length))),
    );
    return () => cancelAnimationFrame(frame);
  }, [text, current]);
  return current;
}
