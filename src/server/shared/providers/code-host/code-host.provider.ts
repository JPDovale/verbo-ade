import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { CodeHost } from '../../../../shared/schemas/code-host.schema';

/**
 * A ferramenta de leitura que a hospedagem dá aos agentes: o nome (como os agentes a conhecem), o
 * programa que ela roda e o que ela aceita, já escrito para a descrição da ferramenta.
 */
export interface Reader {
  readonly tool: string;
  readonly program: string;
  readonly accepts: string;
}

/**
 * O login de uma conta da hospedagem em andamento, pelo fluxo de dispositivo: a página em que a
 * pessoa entra e o código que ela digita lá. A ferramenta da hospedagem espera sozinha a pessoa
 * terminar.
 */
export interface DeviceLogin {
  readonly url: string;
  readonly code: string;
  /** Desiste do login (a ferramenta da hospedagem é encerrada). */
  readonly cancel: () => void;
  /** Termina quando a ferramenta da hospedagem termina: ok se a conta entrou. */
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

/**
 * A hospedagem do código de uma conta, pela pasta dela (onde a ferramenta da hospedagem guarda o
 * login). O adapter declara quem ela é (`descriptor`) e a ferramenta de leitura dos agentes
 * (`reader`): o resto do app lê daqui, nunca escreve o nome dela.
 */
export abstract class CodeHostProvider {
  abstract readonly descriptor: CodeHost;
  abstract readonly reader: Reader;
  /** O repositório (`dono/nome`) de um remoto da hospedagem, por HTTPS ou SSH; fora dela, falha. */
  abstract repository(origin: string | null): Result<string, AppError>;
  /** A execução de CI de um check que falhou, pelo link dele (`null`: o link não diz). */
  abstract runOf(check: Check): Result<string | null, AppError>;
  /**
   * O comando da ferramenta de leitura pronto para rodar no repositório (`dono/nome`), quando o
   * comando o recebe e não diz outro; recusado, com o porquê, se ele não só lê.
   */
  abstract readable(
    args: readonly string[],
    repository: string,
  ): Result<readonly string[], AppError>;
  /** Começa o login na pasta da conta: devolve a página e o código assim que eles aparecem. */
  abstract login(home: string): Promise<Result<DeviceLogin, AppError>>;
  /** Quem está conectado na pasta da conta: o login na hospedagem; `null` sem ninguém. */
  abstract whoami(home: string): Promise<Result<string | null, AppError>>;
  /** A branch, o `origin` e o que não foi commitado na pasta (do git, sem conta nenhuma). */
  abstract checkout(folder: string): Promise<Result<Checkout, AppError>>;
  /**
   * Manda os commits da pasta para a branch dada no repositório (`dono/nome`), pelo HTTPS da
   * hospedagem com o login da conta, sem forçar nada.
   */
  abstract push(
    home: string,
    folder: string,
    target: { readonly repository: string; readonly branch: string },
  ): Promise<Result<string, AppError>>;
  /** Se a branch já existe no repositório (`dono/nome`); na dúvida (a leitura falhou), não. */
  abstract hasBranch(
    home: string,
    repository: string,
    branch: string,
  ): Promise<Result<boolean, AppError>>;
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
  /** Roda um comando da ferramenta da hospedagem (já conferido como só de leitura): o que ela escreveu. */
  abstract read(home: string, args: readonly string[]): Promise<Result<string, AppError>>;
  /** Espera um tempo (entre uma olhada nos checks e outra). */
  abstract pause(ms: number): Promise<Result<void, AppError>>;
}
