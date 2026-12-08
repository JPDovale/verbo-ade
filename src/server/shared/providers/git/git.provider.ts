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

/** A foto do código de uma pasta: o commit (preso por uma referência), a árvore dele e a branch. */
export interface Snapshot {
  readonly commit: string;
  /** O hash da árvore: o mesmo em duas fotos do mesmo código. */
  readonly tree: string;
  readonly branch: string | null;
}

/** O que há numa pasta que só existe nela: o que sairia junto se ela fosse apagada. */
export interface Unsaved {
  /** Os arquivos com mudança sem commit (os novos também, menos os ignorados). */
  readonly changed: number;
  /** Os commits do HEAD que nenhuma branch remota tem (nem a base, quando dada). */
  readonly unpushed: number;
}

/**
 * O git de um projeto: onde o repositório começa, quem é a pessoa nele, as branches e as worktrees.
 * Toda resposta é assíncrona: o servidor segue atendendo enquanto o git trabalha.
 */
export abstract class GitProvider {
  /** A raiz do repositório que contém a pasta (`not-a-repository` quando ela não está num). */
  abstract root(folder: string): Promise<Result<string, AppError>>;
  /** O `user.name` que o git usa na pasta (o do repositório, senão o global); `null` sem ele. */
  abstract author(folder: string): Promise<Result<string | null, AppError>>;
  /** O endereço do `origin` do repositório da pasta; `null` quando ele não tem um. */
  abstract origin(folder: string): Promise<Result<string | null, AppError>>;
  /** As branches locais e as remotas (`origin/…`), sem os `HEAD` simbólicos, em ordem alfabética. */
  abstract branches(folder: string): Promise<Result<readonly string[], AppError>>;
  /** A branch em que a pasta está; `null` com o HEAD solto (ou num repositório sem commit). */
  abstract current(folder: string): Promise<Result<string | null, AppError>>;
  /**
   * Iguala a base local à do origin (envia, avança ou, divergidas, faz o merge das duas como um pull)
   * e devolve o commit confirmado; `null` num projeto só local.
   */
  abstract syncBase(folder: string, base: string): Promise<Result<string | null, AppError>>;
  /**
   * Busca no origin a referência dada (a de um pull request, como `refs/pull/12/head`) e a guarda
   * em `refs/verbo/remote/…`, para o commit dela ficar no repositório: devolve o commit.
   */
  abstract fetchRef(folder: string, ref: string): Promise<Result<string, AppError>>;
  /** Cria uma worktree limpa em `path` (uma pasta que ainda não existe), a partir do `checkout`. */
  abstract addWorktree(
    folder: string,
    path: string,
    checkout: Checkout,
  ): Promise<Result<string, AppError>>;
  /** Tira a worktree (e a pasta dela, mesmo com mudanças), sem apagar a branch. */
  abstract removeWorktree(folder: string, path: string): Promise<Result<string, AppError>>;
  /** A raiz do repositório principal de uma pasta (a de uma worktree é a do repositório dela). */
  abstract main(folder: string): Promise<Result<string, AppError>>;
  /**
   * A foto do código da pasta como está agora (o commitado, o que está no stage, o que não está e
   * os arquivos novos, menos os ignorados), num commit preso pela referência `refs/verbo/<ref>`,
   * sem mexer no índice nem nos arquivos da pasta.
   */
  abstract snapshot(folder: string, ref: string): Promise<Result<Snapshot, AppError>>;
  /** Solta a referência de uma foto (o commit pode ir embora quando o git limpar). */
  abstract release(folder: string, ref: string): Promise<Result<string, AppError>>;
  /**
   * A árvore do código no commit da pasta (o hash dela): muda quando qualquer arquivo do commit
   * muda, e é a mesma em dois commits com o mesmo código.
   */
  abstract tree(path: string): Promise<Result<string, AppError>>;
  /** O commit em que a pasta está (o do HEAD). */
  abstract head(path: string): Promise<Result<string, AppError>>;
  /** Põe a worktree no commit, solta, sem nada a mais (os arquivos ignorados, como dependências, ficam). */
  abstract checkout(path: string, commit: string): Promise<Result<string, AppError>>;
  /**
   * O que a pasta tem sem commit e sem envio; `base` (a referência de onde ela saiu, ou `null`) não
   * conta como trabalho dela. Uma pasta que já sumiu não tem nada.
   */
  abstract unsaved(path: string, base: string | null): Promise<Result<Unsaved, AppError>>;
  /** Renomeia a branch em que a pasta está (sem trocar de branch); um nome que já existe é recusado. */
  abstract rename(path: string, name: string): Promise<Result<string, AppError>>;
  /**
   * Commita, na branch em que a pasta está, só o que mudou nos caminhos dados (relativos a ela: os
   * arquivos novos, os mudados e os apagados), sem levar o resto do índice nem rodar os hooks.
   * Devolve o commit; `null` quando nada mudou neles (os ignorados não contam).
   */
  abstract commit(
    folder: string,
    paths: readonly string[],
    message: string,
  ): Promise<Result<string | null, AppError>>;
}
