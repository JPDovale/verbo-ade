import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** Onde a issue mora: a pasta da conta (o login da hospedagem) e o repositório (`dono/nome`). */
export interface Repo {
  readonly home: string;
  readonly repository: string;
}

/** Um label do repositório: o nome, a cor (hex, sem `#`) e a descrição. */
export interface Label {
  readonly name: string;
  readonly color: string;
  readonly description: string;
}

/** A issue a abrir: o título, o texto (Markdown) e os labels (que já existem no repositório). */
export interface NewIssue {
  readonly title: string;
  readonly body: string;
  readonly labels: readonly string[];
}

/** A issue aberta: o número e o link. */
export interface OpenedIssue {
  readonly number: number;
  readonly url: string;
}

/**
 * Uma issue como ela está agora: os labels e se o número é de um pull request (na hospedagem, todo
 * pull request também é uma issue, com o mesmo número).
 */
export interface IssueState {
  readonly labels: readonly string[];
  readonly pullRequest: boolean;
}

/** Os labels a pôr e a tirar de uma issue. */
export interface Relabel {
  readonly add: readonly string[];
  readonly remove: readonly string[];
}

/**
 * A mudança numa issue: o título, o texto e o estado (aberta de novo, fechada como feita ou como
 * não planejada). O que não vier fica como está.
 */
export interface IssueChange {
  readonly title?: string;
  readonly body?: string;
  readonly state?: 'open' | 'completed' | 'not-planned';
}

/**
 * As issues da hospedagem do código, com o login de uma conta: os labels do repositório, abrir,
 * relabelar, mudar e comentar uma issue. Escreve na hospedagem: quem chama decide o que pode.
 */
export abstract class TrackerProvider {
  /** Os nomes dos labels que o repositório tem. */
  abstract labels(at: Repo): Promise<Result<readonly string[], AppError>>;
  /** Cria o label no repositório (um que já existe não é erro). */
  abstract createLabel(at: Repo, label: Label): Promise<Result<void, AppError>>;
  /** Abre a issue. */
  abstract open(at: Repo, issue: NewIssue): Promise<Result<OpenedIssue, AppError>>;
  /** A issue como está agora: os labels e se é um pull request. */
  abstract issue(at: Repo, number: number): Promise<Result<IssueState, AppError>>;
  /**
   * Põe e tira labels da issue (os que tira, ela tem). Numa falha no meio, o motivo diz o que já
   * mudou.
   */
  abstract relabel(at: Repo, number: number, change: Relabel): Promise<Result<void, AppError>>;
  /** Muda o título, o texto ou o estado da issue: o link dela. */
  abstract edit(at: Repo, number: number, change: IssueChange): Promise<Result<string, AppError>>;
  /** Comenta na issue: o link do comentário. */
  abstract comment(at: Repo, number: number, body: string): Promise<Result<string, AppError>>;
}
