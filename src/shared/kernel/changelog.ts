/** Uma versão do changelog: o número, o dia em que saiu (`AAAA-MM-DD`) e o que mudou, em Markdown. */
export interface Release {
  readonly version: string;
  readonly date: string | null;
  readonly notes: string;
}

/** O título de uma versão: `## 0.0.2 — 2026-12-09` (a data é opcional; o traço, longo ou curto). */
const HEADING = /^## (\d+\.\d+\.\d+\S*)(?:\s+[—–-]\s+(\d{4}-\d{2}-\d{2}))?\s*$/;

/**
 * As versões do `CHANGELOG.md`, na ordem do arquivo (a mais nova em cima): cada `## <versão>` abre
 * uma, e o que vem até a próxima é o texto dela. O que vem antes da primeira (o título do arquivo)
 * fica de fora.
 */
export function changelog(text: string): readonly Release[] {
  const found: { version: string; date: string | null; lines: string[] }[] = [];
  text.split(/\r?\n/).forEach((line) => {
    const heading = HEADING.exec(line);
    if (heading?.[1] !== undefined)
      found.push({ version: heading[1], date: heading[2] ?? null, lines: [] });
    else found.at(-1)?.lines.push(line);
  });
  return found.map(({ version, date, lines }) => ({
    version,
    date,
    notes: lines.join('\n').trim(),
  }));
}
