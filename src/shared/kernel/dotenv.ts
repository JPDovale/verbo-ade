/** Uma linha `NOME=valor` (com `export ` na frente, se tiver): o nome e o resto. */
const LINE = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/;

/** As sequências que um valor entre aspas duplas aceita. */
const ESCAPES: Readonly<Record<string, string>> = {
  n: '\n',
  r: '\r',
  t: '\t',
  '"': '"',
  '\\': '\\',
};

/** O miolo entre aspas duplas, até a primeira aspa sem `\` antes dela (sem ela, até o fim). */
const DOUBLE = /^"((?:\\.|[^"\\])*)/;

/** O valor de uma linha: entre aspas como está (duplas com `\n`, `\"`…), sem aspas até o comentário. */
function valueOf(raw: string): string {
  const text = raw.trim();
  if (text.startsWith("'")) {
    const end = text.indexOf("'", 1);
    return end === -1 ? text.slice(1) : text.slice(1, end);
  }
  if (text.startsWith('"')) {
    const inner = DOUBLE.exec(text)?.[1] ?? '';
    return inner.replace(/\\(.)/g, (whole: string, char: string) => ESCAPES[char] ?? whole);
  }
  return text.replace(/\s+#.*$/, '').trim();
}

/**
 * As variáveis de um texto no formato de um `.env`: uma `NOME=valor` por linha, com `export ` na
 * frente ou não; linhas em branco, comentários (`#`) e o que não é uma atribuição ficam de fora. O
 * valor sem aspas vai até um comentário; entre aspas simples fica como está; entre aspas duplas
 * aceita `\n`, `\t`, `\"` e `\\`. Um nome repetido fica com o último valor.
 */
export function parseEnv(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const match = LINE.exec(line);
    const [, name, raw] = match ?? [];
    if (name !== undefined && raw !== undefined) vars[name] = valueOf(raw);
  }
  return vars;
}
