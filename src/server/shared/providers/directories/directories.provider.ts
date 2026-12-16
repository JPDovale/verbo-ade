import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** Uma pasta de dentro de outra: o nome e o caminho absoluto dela. */
export interface Directory {
  readonly name: string;
  readonly path: string;
}

/** O que uma pasta tem dentro, para quem navega por ela. */
export interface Listing {
  /** O caminho absoluto e normalizado da pasta (sem `..`, sem barra sobrando). */
  readonly path: string;
  /** A pasta de cima; `null` na raiz do disco. */
  readonly parent: string | null;
  /** As pastas de dentro, como o disco as dá (sem ordem, com as ocultas). */
  readonly folders: readonly Directory[];
}

/**
 * As pastas do disco da máquina do servidor, por caminho absoluto: é por onde a interface de outra
 * máquina escolhe a pasta de um projeto, sem o diálogo de pasta do sistema. Só lê nomes de pastas:
 * nenhum arquivo é aberto, e nada é escrito.
 */
export abstract class DirectoriesProvider {
  /** A pasta pessoal do usuário do servidor: de onde a navegação começa. */
  abstract personal(): Result<string, AppError>;
  /**
   * As pastas de dentro de uma pasta. Um atalho (symlink) para uma pasta conta como pasta, com o
   * caminho de onde ele está; o que não se lê (um atalho quebrado) fica de fora. `not-found` quando
   * ela não existe, `not-a-folder` quando é um arquivo e `io-failed` quando o sistema não deixa ler.
   */
  abstract list(path: string): Result<Listing, AppError>;
  /** Se a pasta é a raiz de um repositório git (tem um `.git` dentro). */
  abstract repository(path: string): Result<boolean, AppError>;
}
