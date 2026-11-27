/** A máquina, no que importa para achar o socket local: o sistema, as pastas e o usuário. */
export interface Place {
  readonly platform: string;
  /** A pasta privada do Verbo. */
  readonly secret: string;
  /** A pasta temporária do sistema. */
  readonly tmp: string;
  readonly user: string;
  readonly uid: number;
}

/** Acima disso um caminho de socket do Unix não abre (o limite do sistema fica perto de 104). */
const MAX_SOCKET_PATH = 100;

/**
 * Onde o servidor desta máquina atende a interface: um pipe com o nome do usuário no Windows; nos
 * outros, `server.sock` na pasta privada (que só o dono abre) ou, se o caminho for longo demais,
 * na pasta temporária com o id do usuário. O servidor e a interface calculam por aqui.
 */
export function localSocket(place: Place): string {
  if (place.platform === 'win32') return `\\\\.\\pipe\\verbo-ade-${place.user}`;
  const path = `${place.secret}/server.sock`;
  return path.length <= MAX_SOCKET_PATH ? path : `${place.tmp}/verbo-ade-${String(place.uid)}.sock`;
}
