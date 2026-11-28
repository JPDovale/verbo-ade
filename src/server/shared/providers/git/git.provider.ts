import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** Como uma worktree nasce: de qual referência e em qual branch. */
export interface Checkout {
  /** A referência de onde ela sai (uma branch local, `origin/…` ou um commit). */
  readonly from: string;
  /**
   * A branch dela: uma nova, criada em `from`; a própria `from` (uma branch local que nenhuma outra
   * worktree usa); ou `null`, o HEAD solto em `from`, que nunca disputa branch com ninguém.
   */
  readonly branch: string | null;
}

/** A foto do código de uma pasta: o commit (preso por uma referência) e a branch dela. */
export interface Snapshot {
  readonly commit: string;
  readonly branch: string | null;
}

/** O git de um projeto: onde o repositório começa, quem é a pessoa nele, as branches e as worktrees. */
export abstract class GitProvider {
  /** A raiz do repositório que contém a pasta (`not-a-repository` quando ela não está num). */
  abstract root(folder: string): Result<string, AppError>;
  /** O `user.name` que o git usa na pasta (o do repositório, senão o global); `null` sem ele. */
  abstract author(folder: string): Result<string | null, AppError>;
  /** As branches locais e as remotas (`origin/…`), sem os `HEAD` simbólicos, em ordem alfabética. */
  abstract branches(folder: string): Result<readonly string[], AppError>;
  /** A branch em que a pasta está; `null` com o HEAD solto (ou num repositório sem commit). */
  abstract current(folder: string): Result<string | null, AppError>;
  /** Cria uma worktree limpa em `path` (uma pasta que ainda não existe), a partir do `checkout`. */
  abstract addWorktree(folder: string, path: string, checkout: Checkout): Result<string, AppError>;
  /** Tira a worktree (e a pasta dela, mesmo com mudanças), sem apagar a branch. */
  abstract removeWorktree(folder: string, path: string): Result<string, AppError>;
  /** A raiz do repositório principal de uma pasta (a de uma worktree é a do repositório dela). */
  abstract main(folder: string): Result<string, AppError>;
  /**
   * A foto do código da pasta como está agora (o commitado, o que está no stage, o que não está e
   * os arquivos novos, menos os ignorados), num commit preso pela referência `refs/verbo/<ref>`,
   * sem mexer no índice nem nos arquivos da pasta.
   */
  abstract snapshot(folder: string, ref: string): Result<Snapshot, AppError>;
  /** Solta a referência de uma foto (o commit pode ir embora quando o git limpar). */
  abstract release(folder: string, ref: string): Result<string, AppError>;
  /**
   * A impressão de alguns arquivos no commit da pasta (os lockfiles): muda quando um deles muda;
   * um que não existe também conta.
   */
  abstract fingerprint(path: string, files: readonly string[]): Result<string, AppError>;
  /** Põe a worktree no commit, solta, sem nada a mais (os arquivos ignorados, como dependências, ficam). */
  abstract checkout(path: string, commit: string): Result<string, AppError>;
}
