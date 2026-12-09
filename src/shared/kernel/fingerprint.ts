/**
 * Um resumo curto de um texto (53 bits, em hexadecimal): o mesmo texto dá sempre o mesmo resumo, e
 * uma mudança qualquer dá outro. Não é criptográfico: serve para comparar, não para proteger.
 */
export function fingerprint(text: string): string {
  let one = 0xde_ad_be_ef;
  let other = 0x41_c6_ce_57;
  for (let at = 0; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    one = Math.imul(one ^ code, 2_654_435_761);
    other = Math.imul(other ^ code, 1_597_334_677);
  }
  one = Math.imul(one ^ (one >>> 16), 2_246_822_507);
  one ^= Math.imul(other ^ (other >>> 13), 3_266_489_909);
  other = Math.imul(other ^ (other >>> 16), 2_246_822_507);
  other ^= Math.imul(one ^ (one >>> 13), 3_266_489_909);
  return (4_294_967_296 * (2_097_151 & other) + (one >>> 0)).toString(16);
}

/**
 * A impressão de um build: a versão do app e o resumo do código do servidor. Sai do conteúdo, e não
 * da data do arquivo: dentro do asar de um AppImage a data muda a cada execução, e a interface e o
 * servidor veriam builds diferentes do mesmo código.
 */
export function buildPrint(version: string, code: string): string {
  return `${version}-${fingerprint(code)}`;
}
