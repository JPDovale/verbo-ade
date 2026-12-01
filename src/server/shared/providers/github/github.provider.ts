import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/**
 * O login de uma conta do GitHub em andamento, pelo fluxo de dispositivo: a página em que a pessoa
 * entra e o código que ela digita lá. O `gh` espera sozinho a pessoa terminar.
 */
export interface DeviceLogin {
  readonly url: string;
  readonly code: string;
  /** Desiste do login (o `gh` é encerrado). */
  readonly cancel: () => void;
  /** Termina quando o `gh` termina: ok se a conta entrou. */
  readonly done: Promise<Result<void, AppError>>;
}

/** A pasta de trabalho no git: a branch (`null` com o HEAD solto), o `origin` e o que não foi commitado. */
export interface Checkout {
  readonly branch: string | null;
  /** A URL do remoto `origin` (`null` sem ele). */
  readonly origin: string | null;
  /** As linhas do `git status --porcelain`: o que mudou e ainda não foi commitado. */
  readonly dirty: readonly string[];
}

/** O pull request a abrir: o repositório (`dono/nome`), a branch, a base, o título, o texto e se é rascunho. */
export interface PullRequest {
  readonly repository: string;
  readonly head: string;
  /** A branch em que ele entra (`null`: a padrão do repositório). */
  readonly base: string | null;
  readonly title: string;
  readonly body: string;
  readonly draft: boolean;
}

export interface OpenedPullRequest {
  readonly url: string;
  readonly created: boolean;
}

/** Um check de um pull request: o nome, o workflow, como está e o link dele. */
export interface Check {
  readonly name: string;
  readonly workflow: string;
  readonly bucket: 'pass' | 'fail' | 'pending' | 'skipping' | 'cancel';
  readonly link: string;
}

/** O GitHub de uma conta, pela pasta dela (o `GH_CONFIG_DIR` do `gh`). */
export abstract class GithubProvider {
  /** Começa o login na pasta da conta: devolve a página e o código assim que o `gh` os mostra. */
  abstract login(home: string): Promise<Result<DeviceLogin, AppError>>;
  /** Quem está conectado na pasta da conta: o login do GitHub; `null` sem ninguém. */
  abstract whoami(home: string): Promise<Result<string | null, AppError>>;
  /** A branch, o `origin` e o que não foi commitado na pasta (do git, sem conta nenhuma). */
  abstract checkout(folder: string): Promise<Result<Checkout, AppError>>;
  /**
   * Manda os commits da pasta para a branch dada no repositório (`dono/nome`), pelo HTTPS do GitHub
   * com o login da conta (o `gh` como credencial do git), sem forçar nada.
   */
  abstract push(
    home: string,
    folder: string,
    target: { readonly repository: string; readonly branch: string },
  ): Promise<Result<string, AppError>>;
  /** Abre o pull request ou acha o que já existe para a branch. */
  abstract open(home: string, pull: PullRequest): Promise<Result<OpenedPullRequest, AppError>>;
  /** Os checks do pull request da branch agora (nenhum, enquanto o CI não começou). */
  abstract checks(
    home: string,
    repository: string,
    branch: string,
  ): Promise<Result<readonly Check[], AppError>>;
  /** O log dos passos que falharam numa execução de workflow. */
  abstract failedLog(
    home: string,
    repository: string,
    run: string,
  ): Promise<Result<string, AppError>>;
  /** Roda um comando do `gh` (já conferido como só de leitura): o que ele escreveu. */
  abstract read(home: string, args: readonly string[]): Promise<Result<string, AppError>>;
  /** Espera um tempo (entre uma olhada nos checks e outra). */
  abstract pause(ms: number): Promise<Result<void, AppError>>;
}
