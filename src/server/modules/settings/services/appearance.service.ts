import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Appearance, Language } from '../../../../shared/schemas/settings.schema';
import type { LayoutRepository } from '../repositories/layout.repository';

/**
 * Uma troca na aparência: o que vier troca, o resto fica. No pacote de ícones e na fonte, `null`
 * volta ao padrão (tira o campo do arquivo).
 */
export interface AppearanceChange {
  readonly theme?: string;
  readonly icons?: string | null;
  readonly font?: string | null;
  readonly language?: Language;
}

/** A aparência com a troca: `null` no pacote de ícones ou na fonte tira o campo. */
function changed(appearance: Appearance, change: AppearanceChange): Appearance {
  const { icons, font, ...rest } = { ...appearance, ...change };
  return {
    ...rest,
    ...(icons === null || icons === undefined ? {} : { icons }),
    ...(font === null || font === undefined ? {} : { font }),
  };
}

/**
 * A aparência guardada em `config/appearance.yaml` (sem nada guardado, a padrão). Com uma troca (o
 * tema, o pacote de ícones, a fonte ou o idioma), grava a aparência trocada, mantendo o resto, e a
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
