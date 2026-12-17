import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** O quanto containers gastam agora: CPU em porcentagem de um núcleo e memória em bytes. */
export interface Spent {
  readonly cpu: number;
  readonly memory: number;
}

/** Um compose do projeto e a cópia dele no sandbox. */
export interface Route {
  /** O arquivo do projeto, na cópia do sandbox (o caminho absoluto). */
  readonly file: string;
  /** A cópia reescrita para o sandbox (o caminho absoluto). */
  readonly rewritten: string;
  /** O nome do projeto do compose fora do sandbox (o `name:`, senão a pasta do arquivo). */
  readonly project: string;
}

/**
 * O comando de container pedido dentro de um sandbox, levado às cópias dele: o programa e os
 * argumentos a rodar (sem eles, nada roda), o ambiente com que rodam e o aviso para quem pediu.
 */
export interface Relayed {
  readonly run: { readonly command: string; readonly args: readonly string[] } | null;
  readonly env: Readonly<Record<string, string>>;
  readonly notice: string | null;
}

/**
 * Os containers de um sandbox: os comandos de container rodados nele (pela aplicação, pelos
 * scripts do projeto, por um terminal) vão às cópias reescritas dos composes, com a pasta do
 * projeto de sempre, e a projetos só do sandbox; e parar ou derrubar o que ele subiu.
 */
export abstract class ContainersProvider {
  /**
   * Grava na pasta do sandbox as rotas dos composes dele e devolve as variáveis que a aplicação
   * ganha para que os comandos de container dela passem pelo `relay` (o PATH com `${PATH}` no
   * lugar do de antes). Os serviços `off` (os que o sandbox não escolheu) não sobem nem nomeados.
   */
  abstract isolate(
    folder: string,
    sandbox: string,
    routes: readonly Route[],
    off?: readonly string[],
  ): Result<Record<string, string>, AppError>;
  /**
   * Leva um comando de container pedido dentro do sandbox (os argumentos, a pasta e o ambiente de
   * quem pediu) às rotas gravadas na pasta: o comando a rodar, ou nada quando ele só nomeou serviços
   * desligados. Anota na pasta o projeto que o comando usa.
   */
  abstract relay(
    folder: string,
    args: readonly string[],
    cwd: string,
    env: Readonly<Record<string, string>>,
  ): Result<Relayed, AppError>;
  /** Para os containers dos projetos que o sandbox subiu (eles e os dados ficam). */
  abstract stop(folder: string): Promise<Result<readonly string[], AppError>>;
  /**
   * Derruba os projetos que o sandbox subiu, com os volumes, e devolve à pessoa a posse do que os
   * containers criaram na cópia (`worktree`) como root (as pastas montadas), para ela poder sair.
   */
  abstract down(folder: string, worktree: string): Promise<Result<readonly string[], AppError>>;
  /**
   * As portas do host que os containers dos projetos do sandbox publicam (no ar ou parados): são
   * dele, mesmo ocupadas, quando ele sobe de novo.
   */
  abstract published(folder: string): Promise<Result<readonly number[], AppError>>;
  /**
   * O quanto os containers no ar dos projetos de cada sandbox gastam agora, somados por pasta do
   * `docker` (a pasta sem container no ar, zero). Lido na hora, sem guardar nada.
   */
  abstract usage(
    folders: readonly string[],
  ): Promise<Result<Readonly<Record<string, Spent>>, AppError>>;
  /** Os serviços dos composes do sandbox com um container no ar agora, sem repetir, em ordem. */
  abstract running(folder: string): Promise<Result<readonly string[], AppError>>;
  /**
   * Para os containers no ar dos serviços dados (só eles: os outros e os dados ficam); devolve os
   * serviços que estavam no ar e pararam.
   */
  abstract halt(
    folder: string,
    services: readonly string[],
  ): Promise<Result<readonly string[], AppError>>;
  /**
   * A pasta onde os contêineres desta máquina guardam os dados (as imagens e os volumes), com prazo;
   * `null` quando a máquina não tem como rodar contêineres.
   */
  abstract root(): Promise<Result<string | null, AppError>>;
}
