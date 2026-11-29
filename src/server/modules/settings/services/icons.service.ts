import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Appearance } from '../../../../shared/schemas/settings.schema';
import type { LayoutRepository } from '../repositories/layout.repository';

/** A aparência com o pacote dado, ou sem pacote nenhum (o padrão) quando ele é `null`. */
function withIcons(appearance: Appearance, icons: string | null): Appearance {
  const { icons: _previous, ...rest } = appearance;
  return icons === null ? rest : { ...rest, icons };
}

/** Troca o pacote de ícones em `config/appearance.yaml` (ou volta ao padrão), mantendo o resto. */
export class IconsService {
  constructor(private readonly layout: LayoutRepository) {}

  execute(icons: string | null): Result<Appearance, AppError> {
    const current = this.layout.appearance();
    if (!current.ok) return current;
    return this.layout.saveAppearance(withIcons(current.value, icons));
  }
}
