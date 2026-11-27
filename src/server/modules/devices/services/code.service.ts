import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { CodesRepository } from '../repositories/codes.repository';

/** Por quantos minutos um código de pareamento vale. */
const MINUTES = 10;

/** `a1b2c3d4` → `A1B2-C3D4`: fácil de ditar e de digitar. */
function format(token: string): string {
  const upper = token.toUpperCase();
  return `${upper.slice(0, 4)}-${upper.slice(4, 8)}`;
}

/**
 * Cria um código de pareamento: curto, de uso único, válido por alguns minutos. Quem o digita na
 * outra máquina (com o endereço deste servidor) recebe um token só dela. Os vencidos saem da lista.
 */
export class CodeService {
  constructor(
    private readonly codes: CodesRepository,
    private readonly clock: ClockProvider,
  ) {}

  execute(): Result<{ code: string; minutes: number }, AppError> {
    const now = this.clock.now();
    if (!now.ok) return now;
    const token = this.clock.token();
    if (!token.ok) return token;
    const current = this.codes.all();
    if (!current.ok) return current;
    const moment = Date.parse(now.value);
    const code = format(token.value);
    const kept = current.value.filter((item) => item.until > moment);
    const saved = this.codes.replace([...kept, { code, until: moment + MINUTES * 60_000 }]);
    if (!saved.ok) return saved;
    return ok({ code, minutes: MINUTES });
  }
}
