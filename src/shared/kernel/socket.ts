/** A máquina, no que importa para achar o socket local do Unix: as pastas e o usuário. */
export interface Place {
  /** A pasta privada do Verbo. */
  readonly secret: string;
  /** A pasta temporária do sistema. */
  readonly tmp: string;
  readonly uid: number;
}

/** Acima disso um caminho de socket do Unix não abre (o limite do sistema fica perto de 104). */
const MAX_SOCKET_PATH = 100;

/**
 * Onde o servidor desta máquina atende a interface no Linux e no macOS: `server.sock` na pasta
 * privada (que só o dono abre) ou, se o caminho for longo demais, na pasta temporária com o id do
 * usuário. O servidor e a interface calculam por aqui (a montagem escolhe entre isto e o pipe).
 */
export function unixSocket(place: Place): string {
  const path = `${place.secret}/server.sock`;
  return path.length <= MAX_SOCKET_PATH ? path : `${place.tmp}/verbo-ade-${String(place.uid)}.sock`;
}

/** Onde o servidor desta máquina atende a interface no Windows: um pipe com o nome do usuário. */
export function windowsPipe(user: string): string {
  return `\\\\.\\pipe\\verbo-ade-${user}`;
}
