import { useEffect, useRef, useState } from 'react';

/** A caixa partida no cursor, no começo do ditado: o texto entra entre as duas partes. */
interface Split {
  readonly before: string;
  readonly after: string;
  /** Onde (o chat) o ditado começou. */
  readonly scope: string | undefined;
}

/** Se o texto vizinho do ditado pede um espaço entre os dois (existe e não é espaço em branco). */
function spaced(neighbor: string | undefined): boolean {
  return neighbor !== undefined && neighbor.trim() !== '';
}

/** A caixa com o texto ditado entre as duas partes (sem texto, só as duas, como eram). */
function composed({ before, after }: Split, dictated: string): string {
  if (dictated === '') return `${before}${after}`;
  const left = spaced(before.at(-1)) ? ' ' : '';
  const right = spaced(after.at(0)) ? ' ' : '';
  return `${before}${left}${dictated}${right}${after}`;
}

/** O que o ditado lembra: o cursor da caixa e, durante o ditado, onde ela se partiu. */
interface Memory {
  cursor: number | undefined;
  split: Split | undefined;
}

/** Fecha o ditado em curso, esquecendo a partida e o cursor: devolve a partida (nada, sem ditado). */
function closed(memory: Memory): Split | undefined {
  const open = memory.split;
  memory.split = undefined;
  memory.cursor = undefined;
  return open;
}

export interface Dictation {
  /** Há um ditado em curso: a caixa fica só leitura e o texto dela é provisório. */
  readonly dictating: boolean;
  /** Onde o cursor da caixa está (o fim da seleção), a cada mudança. */
  readonly caret: (position: number) => void;
  /** O ditado começa onde o cursor está (sem cursor conhecido, no fim do texto). */
  readonly start: () => void;
  /** Todo o texto ouvido até agora, no lugar do parcial anterior. */
  readonly partial: (text: string) => void;
  /** O texto final, no lugar do parcial: a caixa destrava. */
  readonly finish: (text: string) => void;
  /** Desfaz o ditado (falha, cancelamento): a caixa volta como estava e destrava. */
  readonly undo: () => void;
}

/**
 * O ditado dentro da caixa da mensagem: no começo, a caixa se parte no cursor (uma seleção fica, e
 * o texto entra depois dela), e o texto ditado entra entre as duas partes, com um espaço de cada
 * lado só quando o vizinho não é espaço em branco. Cada parcial substitui o anterior; o final
 * substitui o último parcial. Desfazer, ou sair do `scope` (o chat aberto) em que o ditado começou,
 * devolve a caixa exatamente como estava. Fora de um ditado, parcial e final não mudam nada.
 */
export function useDictation(
  text: string,
  setText: (text: string) => void,
  scope: string | undefined,
): Dictation {
  const [dictating, setDictating] = useState(false);
  const memory = useRef<Memory>({ cursor: undefined, split: undefined });
  const end = (heard: string): void => {
    const open = closed(memory.current);
    if (open === undefined) return;
    setDictating(false);
    setText(composed(open, heard));
  };
  useEffect(() => {
    const kept = memory.current;
    return () => {
      if (kept.split?.scope !== scope) return;
      const open = closed(kept);
      if (open === undefined) return;
      setDictating(false);
      setText(composed(open, ''));
    };
  }, [scope, setText]);
  return {
    dictating,
    caret: (position) => {
      memory.current.cursor = position;
    },
    start: () => {
      const at = Math.min(memory.current.cursor ?? text.length, text.length);
      memory.current.split = { before: text.slice(0, at), after: text.slice(at), scope };
      setDictating(true);
    },
    partial: (heard) => {
      const open = memory.current.split;
      if (open !== undefined) setText(composed(open, heard));
    },
    finish: end,
    undo: () => end(''),
  };
}
