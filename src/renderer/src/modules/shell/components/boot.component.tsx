import type { ReactElement } from 'react';
import { Sidebar } from '../../../design-system/primitives/sidebar.primitive';
import { Skeleton } from '../../../design-system/primitives/skeleton.primitive';
import { Tile } from '../../../design-system/primitives/tile.primitive';

/**
 * A primeira abertura neste aparelho, antes de o servidor dizer a aparência: o esboço da seção de
 * trabalho (a barra lateral com a pasta pessoal e um projeto, e uma janela vazia), sem texto, para
 * nada aparecer num idioma ou numa cor que logo troca.
 */
export function BootComponent({ collapsed }: { readonly collapsed: boolean }): ReactElement {
  return (
    <>
      <Sidebar collapsed={collapsed} label="Verbo ADE">
        <Skeleton heading rows={3} />
        <Skeleton heading rows={2} />
      </Sidebar>
      <Tile>{null}</Tile>
    </>
  );
}
