/**
 * O texto com `${NOME}` (ou `$NOME`) trocado pelo valor da variável, só para as variáveis dadas: as
 * outras ficam como estão, para o programa que lê o texto resolvê-las.
 */
export function fill(text: string, vars: Readonly<Record<string, string>>): string {
  return text.replace(
    /\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*)/g,
    (whole: string, braced: string | undefined, bare: string | undefined) => {
      const name = braced ?? bare ?? '';
      return Object.hasOwn(vars, name) ? (vars[name] ?? whole) : whole;
    },
  );
}
