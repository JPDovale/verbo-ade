import type { ReactElement } from 'react';
import { Area } from '../../../design-system/primitives/area.primitive';
import { Sidebar } from '../../../design-system/primitives/sidebar.primitive';
import { Skeleton } from '../../../design-system/primitives/skeleton.primitive';
import { Tile } from '../../../design-system/primitives/tile.primitive';
import { useText } from '../../language/hooks/use-text.hook';

/**
 * O peso da área das janelas no palco: o mesmo da mesa de janelas da seção de trabalho (a `SCALE` do
 * painel dos agentes), para o esboço ocupar a mesma caixa.
 */
const WINDOWS = 48;

/**
 * O esboço da seção de trabalho (a barra lateral com a pasta pessoal e um projeto, e uma janela
 * vazia), sem texto: na primeira abertura neste aparelho, antes de o servidor dizer a aparência (para
 * nada aparecer num idioma ou numa cor que logo troca), e enquanto o foco troca de máquina. A barra
 * lateral e a área das janelas têm as mesmas caixas das do trabalho (a área, o mesmo elemento de fora
 * da mesa de janelas): nada pula quando o trabalho chega no lugar dele.
 */
export function BootComponent({ collapsed }: { readonly collapsed: boolean }): ReactElement {
  const { product } = useText();
  return (
    <>
      <Sidebar collapsed={collapsed} label={product}>
        <Skeleton heading rows={3} />
        <Skeleton heading rows={2} />
      </Sidebar>
      <Area direction="row" weight={WINDOWS}>
        <Tile>{null}</Tile>
      </Area>
    </>
  );
}
