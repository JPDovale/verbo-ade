/**
 * O mesmo repositório, em qualquer forma do endereço do `origin` (`git@github.com:ana/loja.git`,
 * `https://github.com/ana/loja`, `ssh://git@github.com/ana/loja/`): o servidor (em minúsculas) e o
 * caminho, sem usuário, porta, protocolo nem `.git`. É como as pastas de um contexto se reconhecem em
 * máquinas diferentes, onde cada pessoa clonou num lugar e talvez por outro protocolo.
 */
export function remoteKey(url: string): string {
  const trimmed = url
    .trim()
    .replace(/\/+$/, '')
    .replace(/\.git$/, '');
  const scp = /^(?:[^@/]+@)?([^:/]+):(?!\/)(.+)$/.exec(trimmed);
  if (scp !== null) return `${scp[1]?.toLowerCase() ?? ''}/${scp[2] ?? ''}`;
  const parsed = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/(.+)$/i.exec(trimmed);
  if (parsed !== null) return `${parsed[1]?.toLowerCase() ?? ''}/${parsed[2] ?? ''}`;
  return trimmed;
}

/** O nome do repositório no endereço: o último pedaço do caminho (`loja`, de `github.com/ana/loja`). */
export function remoteName(url: string): string {
  return remoteKey(url).split('/').pop() ?? url;
}
