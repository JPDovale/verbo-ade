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
 * O docker de um sandbox: um `docker` só dele, que vai à frente no PATH e leva todo `docker
 * compose` à cópia reescrita do compose (com a pasta do projeto de sempre) e a um projeto só do
 * sandbox; e parar ou derrubar os containers que ele subiu.
 */
export abstract class ContainersProvider {
  /**
   * Grava o `docker` do sandbox na pasta (que vai à frente no PATH); devolve a pasta. Os serviços
   * `off` (os que o sandbox não escolheu) não sobem nem nomeados: o `up`, `start`, `create` e
   * `restart` de um compose do sandbox os deixam de fora.
   */
  abstract shim(
    folder: string,
    sandbox: string,
    routes: readonly Route[],
    off?: readonly string[],
  ): Result<string, AppError>;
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
}
