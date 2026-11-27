import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { ServicesProvider } from '../../../shared/providers/services/services.provider';

/** Tira o serviço do sistema: o servidor para de subir sozinho. */
export class UninstallService {
  constructor(private readonly services: ServicesProvider) {}

  execute(): Result<string, AppError> {
    return this.services.uninstall();
  }
}
