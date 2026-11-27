import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Command } from '../../../../shared/schemas/host.schema';

/** O que está rodando: a versão do app, a impressão do código do servidor e o nome da máquina. */
export interface Identity {
  readonly version: string;
  readonly build: string;
  readonly hostname: string;
}

/** O processo do servidor: quem ele é, como subi-lo de novo e reiniciá-lo. */
export abstract class LifecycleProvider {
  abstract identity(): Result<Identity, AppError>;
  abstract command(): Result<Command, AppError>;
  /**
   * Sai logo depois de responder, com o código de "reinicie": o serviço do sistema (ou a interface,
   * sem serviço) sobe o servidor de novo, já com o código atual.
   */
  abstract restart(): Result<boolean, AppError>;
}
