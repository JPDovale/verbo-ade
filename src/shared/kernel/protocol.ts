/** As versões do protocolo que uma ponta fala, da mais velha à mais nova. */
export interface Range {
  readonly min: number;
  readonly max: number;
}

/**
 * A versão em que as duas pontas conversam: a mais nova que as duas falam. Um cliente antigo diz
 * uma versão só (um número). `undefined` quando as faixas não se tocam.
 */
export function negotiate(server: Range, client: number | Range): number | undefined {
  const asked = typeof client === 'number' ? { min: client, max: client } : client;
  const chosen = Math.min(server.max, asked.max);
  return chosen >= Math.max(server.min, asked.min) ? chosen : undefined;
}
