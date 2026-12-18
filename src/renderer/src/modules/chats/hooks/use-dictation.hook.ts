import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';

/** A caixa partida no cursor, no começo do ditado: o texto entra entre as duas partes. */
interface Split {
  /** O texto de um envio que falhou durante o ditado: fica à frente de tudo, até o fim dele. */
  readonly ahead: string;
  readonly before: string;
  readonly after: string;
  /** Onde (o chat) o ditado começou. */
  readonly scope: string | undefined;
}

/** Onde o texto ouvido está no texto da caixa (`start` incluído, `end` não). */
interface Heard {
  readonly start: number;
  readonly end: number;
}

/** A caixa durante o ditado e onde o texto ouvido está nela, sem os espaços de junção. */
interface Composition {
  readonly text: string;
  readonly heard: Heard;
}

/** Se o texto vizinho do ditado pede um espaço entre os dois (existe e não é espaço em branco). */
function spaced(neighbor: string | undefined): boolean {
  return neighbor !== undefined && neighbor.trim() !== '';
}

/** Um texto à frente do outro, com uma quebra de linha entre os dois só quando há os dois. */
function fronted(first: string, rest: string): string {
  if (first === '') return rest;
  return rest === '' ? first : `${first}\n${rest}`;
}

/**
 * A caixa com o texto ditado entre as duas partes (sem texto, só as duas, como eram), com o texto
 * de um envio que falhou à frente de tudo.
 */
function composed({ ahead, before, after }: Split, dictated: string): Composition {
  const left = dictated !== '' && spaced(before.at(-1)) ? ' ' : '';
  const right = dictated !== '' && spaced(after.at(0)) ? ' ' : '';
  const body = `${before}${left}${dictated}${right}${after}`;
  const text = fronted(ahead, body);
  const start = text.length - body.length + before.length + left.length;
  return { text, heard: { start, end: start + dictated.length } };
}

/** O que o ditado lembra: o cursor da caixa e, durante o ditado, onde ela se partiu e o último parcial. */
interface Memory {
  cursor: number | undefined;
  split: Split | undefined;
  heard: string;
}

/** Fecha o ditado em curso, esquecendo a partida, o parcial e o cursor: devolve a partida (nada, sem ditado). */
function closed(memory: Memory): Split | undefined {
  const open = memory.split;
  memory.split = undefined;
  memory.cursor = undefined;
  memory.heard = '';
  return open;
}

export interface Dictation {
  /** Há um ditado em curso: a caixa fica só leitura e o texto dela é provisório. */
  readonly dictating: boolean;
  /** Onde o texto ouvido está na caixa, durante o ditado (vazio antes do primeiro parcial). */
  readonly heard: Heard | undefined;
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
  /**
   * O texto de um envio que falhou volta à frente da caixa: durante o ditado, à frente de tudo até
   * o fim dele (o final, desfazer e trocar de chat o mantêm); sem ditado, à frente do que houver.
   */
  readonly restore: (failed: string) => void;
}

/**
 * O ditado dentro da caixa da mensagem: no começo, a caixa se parte no cursor (uma seleção fica, e
 * o texto entra depois dela), e o texto ditado entra entre as duas partes, com um espaço de cada
 * lado só quando o vizinho não é espaço em branco. Cada parcial substitui o anterior; o final
 * substitui o último parcial. Desfazer, ou sair do `scope` (o chat aberto) em que o ditado começou,
 * devolve a caixa exatamente como estava. Fora de um ditado, parcial e final não mudam nada. O texto
 * de um envio que falhou nunca se perde: ele volta à frente da caixa, com ou sem ditado.
 */
export function useDictation(
  text: string,
  setText: Dispatch<SetStateAction<string>>,
  scope: string | undefined,
): Dictation {
  const [heard, setHeard] = useState<Heard>();
  const memory = useRef<Memory>({ cursor: undefined, split: undefined, heard: '' });
  const show = (open: Split, dictated: string): void => {
    const composition = composed(open, dictated);
    setText(composition.text);
    setHeard(composition.heard);
  };
  const end = (dictated: string): void => {
    const open = closed(memory.current);
    if (open === undefined) return;
    setHeard(undefined);
    setText(composed(open, dictated).text);
  };
  useEffect(() => {
    const kept = memory.current;
    return () => {
      if (kept.split?.scope !== scope) return;
      const open = closed(kept);
      if (open === undefined) return;
      setHeard(undefined);
      setText(composed(open, '').text);
    };
  }, [scope, setText]);
  return {
    dictating: heard !== undefined,
    heard,
    caret: (position) => {
      memory.current.cursor = position;
    },
    start: () => {
      const at = Math.min(memory.current.cursor ?? text.length, text.length);
      const open = { ahead: '', before: text.slice(0, at), after: text.slice(at), scope };
      memory.current.split = open;
      memory.current.heard = '';
      show(open, '');
    },
    partial: (dictated) => {
      const open = memory.current.split;
      if (open === undefined) return;
      memory.current.heard = dictated;
      show(open, dictated);
    },
    finish: end,
    undo: () => end(''),
    restore: (failed) => {
      const open = memory.current.split;
      if (open === undefined) {
        setText((current) => fronted(failed, current));
        return;
      }
      const ahead = { ...open, ahead: fronted(failed, open.ahead) };
      memory.current.split = ahead;
      show(ahead, memory.current.heard);
    },
  };
}
