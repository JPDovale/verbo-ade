import type { ReactElement } from 'react';
import { Strip } from '../../../design-system/primitives/strip.primitive';
import { Tab } from '../../../design-system/primitives/tab.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import { useLabel, type Label } from '../hooks/use-label.hook';
import type { Dragging } from '../hooks/use-moves.hook';
import type { Tile, Tiles } from '../hooks/use-tiles.hook';

export interface TabsComponentProps {
  readonly tile: Tile;
  readonly tiles: Tiles;
  /** Os nomes que as abas contaram (as que ainda não contaram ficam com o nome pelo que mostram). */
  readonly labels: Readonly<Record<string, Label>>;
  /** Arrastar as abas (para outra janela, ou para uma janela nova); sem ele, elas não se arrastam. */
  readonly dragging?: Dragging | undefined;
}

/**
 * A faixa das abas de uma janela, como num navegador: tocar numa a põe à mostra, o X a fecha, e
 * arrastá-la a leva para o centro de outra janela (vira aba dela) ou para um lado (vira uma janela).
 */
export function TabsComponent({ tile, tiles, labels, dragging }: TabsComponentProps): ReactElement {
  const text = useText();
  const label = useLabel();
  return (
    <Strip variant="tabs">
      {tile.tabs.map((tab) => {
        const shown = labels[tab.id] ?? label(tab.context, {});
        const moves = dragging?.tab(tab.id);
        return (
          <Tab
            active={tab.id === tile.active}
            closeLabel={text.close}
            icon={shown.icon}
            key={tab.id}
            label={shown.label}
            onClose={() => tiles.close(tab.id)}
            onDragEnd={moves?.onDragEnd}
            onDragStart={moves?.onDragStart}
            onPress={() => tiles.select(tab.id)}
          />
        );
      })}
    </Strip>
  );
}
