import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { BrowserCommand } from '../../../../shared/schemas/browser.schema';
import type { RelayRepository } from '../repositories/relay.repository';

/** Quanto a interface espera um pedido antes de perguntar de novo (abaixo de qualquer proxy). */
const WAIT_MS = 25_000;

/** A interface se oferece para atender os agentes: o próximo pedido ao navegador, ou `null`. */
export class WaitService {
  constructor(private readonly relay: RelayRepository) {}

  async execute(pilot: string): Promise<Result<BrowserCommand | null, AppError>> {
    return ok(await this.relay.next(pilot, WAIT_MS));
  }
}
