import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type {
  Appearance,
  Backdrop,
  Glass,
  Language,
} from '../../../../shared/schemas/settings.schema';
import type { LayoutRepository } from '../repositories/layout.repository';

/** Uma troca na aparência: o que vier troca, o resto fica. Na fonte, `null` volta à padrão (tira o campo do arquivo). */
export interface AppearanceChange {
  readonly theme?: string;
  readonly font?: string | null;
  readonly language?: Language;
  readonly glass?: Glass;
  readonly backdrop?: Backdrop;
}

/** A aparência com a troca: `null` na fonte tira o campo. */
function changed(appearance: Appearance, change: AppearanceChange): Appearance {
  const { font, ...rest } = { ...appearance, ...change };
  return { ...rest, ...(font === null || font === undefined ? {} : { font }) };
}

/**
 * A aparência guardada em `config/appearance.yaml` (sem nada guardado, a padrão). Com uma troca (o
 * tema, a fonte, o idioma, o vidro ou o fundo), grava a aparência trocada, mantendo o resto, e a
 * devolve.
 */
export class AppearanceService {
  constructor(private readonly layout: LayoutRepository) {}

  execute(change: AppearanceChange = {}): Result<Appearance, AppError> {
    const current = this.layout.appearance();
    if (!current.ok || Object.keys(change).length === 0) return current;
    return this.layout.saveAppearance(changed(current.value, change));
  }
}
