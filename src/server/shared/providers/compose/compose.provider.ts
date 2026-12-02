import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** Uma porta que um serviço do compose publica no host. */
export interface Published {
  readonly service: string;
  /** A porta dentro do container. */
  readonly target: number;
  readonly protocol: string;
  /** O endereço do host em que ela é publicada, como está escrito (`127.0.0.1`, `${BIND:-0.0.0.0}`). */
  readonly ip: string | null;
  /** A porta do host de sempre (o número, ou o padrão da variável); `null` quando o compose sorteia. */
  readonly host: number | null;
}

/** Um serviço do compose: o nome e os serviços de que ele depende (o `depends_on`). */
export interface ComposeService {
  readonly name: string;
  readonly needs: readonly string[];
}

/**
 * Um compose lido: o nome do projeto (o `name:`, se tem), as portas publicadas e os serviços, na
 * ordem.
 */
export interface Inspected {
  readonly name: string | null;
  readonly published: readonly Published[];
  readonly services: readonly ComposeService[];
}

/** Como reescrever um compose para um sandbox. */
export interface Rewrite {
  /** O nome do projeto do compose no sandbox. */
  readonly project: string;
  /** A porta do sandbox de cada porta publicada (as que faltarem ficam como estão). */
  readonly ports: readonly (Published & { readonly port: number })[];
  /** As portas de sempre → as do sandbox, onde aparecem nos valores (endereços, padrões). */
  readonly moves: Readonly<Record<number, number>>;
  /**
   * Os serviços que ficam desligados no sandbox: ganham um `profile` que ninguém liga, e o `docker
   * compose up` sem nomes os pula (nomeado na linha de comando, o serviço ainda sobe).
   */
  readonly off?: readonly string[];
}

/** Os arquivos do docker compose: o que publicam no host, e uma cópia que não disputa nada com outra. */
export abstract class ComposeProvider {
  abstract inspect(text: string): Result<Inspected, AppError>;
  /**
   * O compose sem nome fixo de container, com o projeto dado, cada porta publicada na porta do
   * sandbox, as portas de sempre trocadas nos valores e os serviços desligados num `profile` que
   * ninguém liga (o resto, comentários e âncoras, fica).
   */
  abstract rewrite(text: string, rewrite: Rewrite): Result<string, AppError>;
}
