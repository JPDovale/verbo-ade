/** Onde uma porta aparece como endereço: `localhost:5432`, `127.0.0.1:4317`, `host.docker.internal:4317`. */
const ADDRESS =
  /(\blocalhost|\b127\.0\.0\.1|\b0\.0\.0\.0|\bhost\.docker\.internal|\bhost\.containers\.internal|\[::1?\])(:)(\d{2,5})\b/g;

/** O valor padrão de uma variável de porta: `${GRPC_PORT:-4317}` (ou `${GRPC_PORT-4317}`). */
const FALLBACK = /(\$\{[A-Za-z_][A-Za-z0-9_]*:?-)(\d{2,5})(\})/g;

/** Uma linha de `.env` que diz uma porta: `REDIS_PORT=6379`, `export PORT="3333"`. */
const LINE =
  /^(\s*(?:export\s+)?(?:[A-Za-z_][A-Za-z0-9_]*)?PORT\s*[=:]\s*["']?)(\d{2,5})(["']?\s*)$/gm;

/**
 * O texto com as portas de sempre trocadas pelas do sandbox (`moves`: a porta de sempre → a dele),
 * onde elas aparecem como porta: num endereço (`localhost:5432`), no padrão de uma variável
 * (`${GRPC_PORT:-4317}`) e numa linha de porta de um `.env` (`REDIS_PORT=6379`). Um número solto
 * qualquer, fora disso, fica como está.
 */
export function relocate(text: string, moves: Readonly<Record<number, number>>): string {
  const moved = (port: string): string => String(moves[Number(port)] ?? port);
  return text
    .replace(
      ADDRESS,
      (_whole: string, host: string, colon: string, port: string) =>
        `${host}${colon}${moved(port)}`,
    )
    .replace(
      FALLBACK,
      (_whole: string, head: string, port: string, tail: string) => `${head}${moved(port)}${tail}`,
    )
    .replace(
      LINE,
      (_whole: string, head: string, port: string, tail: string) => `${head}${moved(port)}${tail}`,
    );
}
