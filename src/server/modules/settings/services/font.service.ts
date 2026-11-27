import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Appearance } from '../../../../shared/schemas/settings.schema';
import type { LayoutRepository } from '../repositories/layout.repository';

/** A aparência com a fonte dada, ou sem fonte nenhuma (a padrão) quando ela é `null`. */
function withFont(appearance: Appearance, font: string | null): Appearance {
  const { font: _previous, ...rest } = appearance;
  return font === null ? rest : { ...rest, font };
}

/** Troca a fonte em `config/appearance.yaml` (ou volta à padrão), mantendo o resto da aparência. */
export class FontService {
  constructor(private readonly layout: LayoutRepository) {}

  execute(font: string | null): Result<Appearance, AppError> {
    const current = this.layout.appearance();
    if (!current.ok) return current;
    return this.layout.saveAppearance(withFont(current.value, font));
  }
}
