import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { CodesRepository } from '../repositories/codes.repository';
import type { PairedRepository } from '../repositories/paired.repository';

/** O código como a pessoa digitou: sem espaços, em maiúsculas, com ou sem o hífen. */
function normalize(code: string): string {
  const clean = code.replaceAll(/[\s-]/g, '').toUpperCase();
  return `${clean.slice(0, 4)}-${clean.slice(4)}`;
}

/**
 * Troca um código de pareamento válido pelo token de uma máquina nova: o código some (é de uso
 * único), a máquina entra na lista e o token vai para o cofre. Código vencido ou desconhecido não
 * diz qual dos dois foi.
 */
export class ClaimService {
  constructor(
    private readonly codes: CodesRepository,
    private readonly devices: PairedRepository,
    private readonly clock: ClockProvider,
    private readonly keys: ClockProvider,
  ) {}

  execute(code: string, name: string): Result<string, AppError> {
    const now = this.clock.now();
    if (!now.ok) return now;
    const current = this.codes.all();
    if (!current.ok) return current;
    const moment = Date.parse(now.value);
    const wanted = normalize(code);
    const valid = current.value.filter((item) => item.until > moment);
    if (!valid.some((item) => item.code === wanted))
      return fail({ code: 'invalid-code', message: 'Código de pareamento inválido ou vencido.' });
    const spent = this.codes.replace(valid.filter((item) => item.code !== wanted));
    if (!spent.ok) return spent;
    return this.enroll(name, now.value);
  }

  private enroll(name: string, now: string): Result<string, AppError> {
    const id = this.clock.token();
    if (!id.ok) return id;
    const token = this.keys.token();
    if (!token.ok) return token;
    const stored = this.devices.keep(id.value, token.value);
    if (!stored.ok) return stored;
    const saved = this.devices.save({ id: id.value, name, paired: now, seen: now });
    return saved.ok ? ok(token.value) : saved;
  }
}
