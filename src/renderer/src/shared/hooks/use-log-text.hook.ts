import type { Piece } from '../../../../shared/kernel/cursor';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import { useResources, type Resource, type Watch } from './use-resources.hook';

/** O texto já lido de uma saída e onde ela continua. */
interface Read {
  readonly text: string;
  readonly next: number;
}

/** O máximo de texto guardado de uma saída: o começo vai embora (como no servidor). */
const KEEP = 1_000_000;

/** Junta o pedaço ao que já se tinha: se começa onde o lido acabou, vai no fim; senão, vale sozinho. */
function joined(current: Read | undefined, piece: Piece): Read {
  const text =
    current !== undefined && current.next === piece.start ? current.text + piece.text : piece.text;
  return { text: text.slice(-KEEP), next: piece.next };
}

function resourceOf(
  read: (from: number | undefined) => Promise<Result<Piece, AppError>>,
  watch: readonly Watch[],
): Resource<Read> {
  return {
    load: async (current) => {
      const piece = await read(current?.next);
      return piece.ok ? joined(current, piece.value) : (current ?? { text: '', next: 0 });
    },
    watch,
  };
}

/**
 * O texto de uma saída (a de um sandbox, a de uma execução de testes) com o cursor: lida inteira na
 * primeira vez e, a cada evento de `watch`, só o que veio depois de `next`. Um pedaço que não continua
 * o lido (a saída recomeçou) vale sozinho. Dividida por quem mostra a mesma `key`.
 */
export function useLogText(
  key: string,
  read: (from: number | undefined) => Promise<Result<Piece, AppError>>,
  watch: readonly Watch[],
): string {
  return useResources([key], () => resourceOf(read, watch)).values.get(key)?.text ?? '';
}
