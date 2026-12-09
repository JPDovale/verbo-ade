import type { ReactElement } from 'react';
import { Icon, type IconName } from './icon.primitive';

/** Um ícone num quadradinho, do tamanho do logotipo de um servidor (o de um eval, de um gatilho). */
export function IconTile({
  name,
  accent = false,
}: {
  readonly name: IconName;
  /** Na cor de destaque (o que está rodando). */
  readonly accent?: boolean;
}): ReactElement {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-line">
      <Icon name={name} size="small" tone={accent ? 'accent' : 'inherit'} />
    </span>
  );
}
