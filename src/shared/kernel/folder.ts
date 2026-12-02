/** Se o caminho já é absoluto (`/repos/loja`, `C:\\repos\\loja`). */
function absolute(given: string): boolean {
  return /^(?:[A-Za-z]:)?[\\/]/.test(given);
}

/**
 * A pasta em que uma ferramenta de um agente age: sem caminho (ou vazio), a pasta dele (`home`); com
 * um, ele mesmo, se absoluto, ou relativo à pasta dele.
 */
export function folderOf(home: string, given: unknown): string {
  if (typeof given !== 'string' || given.trim() === '') return home;
  const path = given.trim();
  return absolute(path) ? path : `${home.replace(/[\\/]+$/, '')}/${path}`;
}
