import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { CodeHost } from '../../../../shared/schemas/code-host.schema';
import type { ChatPull } from '../../../../shared/schemas/pull.schema';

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

/** Um pull request aberto no repositório: o que diz quem ele é e onde está o código dele. */
export interface OpenPull {
  readonly number: number;
  readonly title: string;
  readonly url: string;
  /** Rascunho: ainda não está pronto para revisão. */
  readonly draft: boolean;
  /** Quando ele foi aberto, em ISO 8601. */
  readonly created: string;
  /** A branch dele e a branch em que ele entra. */
  readonly branch: string;
  readonly base: string;
  /** O commit da ponta dele agora. */
  readonly commit: string;
  /** A referência do remoto que guarda o código dele (mesmo vindo de um fork), para o git buscar. */
  readonly ref: string;
  /** A branch dele mora noutro repositório (um fork): ninguém daqui manda commits para ela. */
  readonly fork: boolean;
}

/**
 * O que o detector de mudanças viu nos pull requests de um repositório: se algo mudou desde a olhada
 * anterior e, por branch, a marca do PR mais novo dela (muda quando ele muda: um commit, o estado, o
 * título, uma revisão). Uma branch fora de `stamps` não mudou por último (ou não tem PR).
 */
export interface PullChanges {
  readonly changed: boolean;
  readonly stamps: ReadonlyMap<string, string>;
}

/** Um comentário numa linha do pull request: o arquivo, a linha (do arquivo novo) e o texto. */
interface LineComment {
  readonly path: string;
  readonly line: number;
  readonly body: string;
}

/**
 * A revisão de um pull request: o veredito (aprovar, pedir mudanças ou só comentar), o texto, o
 * commit revisado e os comentários de linha.
 */
export interface Review {
  readonly event: 'approve' | 'request-changes' | 'comment';
  readonly body: string;
  readonly commit: string;
  readonly comments: readonly LineComment[];
}

/** O merge de um pull request: como (commit de merge, squash ou rebase) e o commit que tem de estar na ponta. */
export interface Merge {
  readonly method: 'merge' | 'squash' | 'rebase';
  readonly commit: string;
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
  /** Os pull requests abertos no repositório (`dono/nome`), do mais antigo para o mais novo. */
  abstract pulls(home: string, repository: string): Promise<Result<readonly OpenPull[], AppError>>;
  /**
   * O pull request mais novo de cada branch no repositório (`dono/nome`), aberto ou não, como está
   * agora: o link, o estado, o tamanho, os checks e a revisão (`null`: a branch não tem PR). Uma
   * leitura só para todas as branches dadas, em lotes.
   */
  abstract pullsOf(
    home: string,
    repository: string,
    branches: readonly string[],
  ): Promise<Result<ReadonlyMap<string, ChatPull | null>, AppError>>;
  /**
   * O que mudou nos pull requests do repositório (`dono/nome`) desde a olhada anterior da conta: se
   * algo mudou e, das branches dos que mudaram por último, a marca do PR mais novo de cada uma.
   */
  abstract changes(home: string, repository: string): Promise<Result<PullChanges, AppError>>;
  /** Publica a revisão no pull request (`number`) do repositório: o link dela. */
  abstract review(
    home: string,
    repository: string,
    number: number,
    review: Review,
  ): Promise<Result<string, AppError>>;
  /** Faz o merge do pull request, só se a ponta dele ainda é o commit dado: o que a ferramenta disse. */
  abstract merge(
    home: string,
    repository: string,
    number: number,
    merge: Merge,
  ): Promise<Result<string, AppError>>;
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
  /** Espera um tempo (entre uma olhada nos checks e outra, ou juntando os pedidos de uma leitura). */
  abstract pause(ms: number): Promise<Result<void, AppError>>;
}
