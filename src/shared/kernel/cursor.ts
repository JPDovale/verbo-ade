/** Um pedaço de uma saída: o texto, de onde ele começa e onde termina (em caracteres desde o começo). */
export interface Piece {
  readonly text: string;
  readonly start: number;
  readonly next: number;
}

/**
 * O que há de uma saída guardada só pelo fim (`text`, depois de `dropped` caracteres que já foram
 * embora) a partir de `from` (sem ele, toda a guardada). Um `from` de antes do que sobrou começa no
 * que sobrou: quem lê vê `start` diferente do que pediu e refaz a tela.
 */
export function pieceOf(text: string, dropped: number, from?: number): Piece {
  const next = dropped + text.length;
  const start = from === undefined ? dropped : Math.min(Math.max(from, dropped), next);
  return { text: text.slice(start - dropped), start, next };
}
