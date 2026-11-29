import type { ReactElement } from 'react';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { PackArt } from '../../../design-system/primitives/pack-art.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import { useIconPacks, type IconPackOption } from '../hooks/use-icon-packs.hook';

/** Um pacote na lista: dois mascotes desenhados por ele e o nome. */
function Sample({ pack }: { readonly pack: IconPackOption }): ReactElement {
  return (
    <Stack direction="row" gap="small">
      <PackArt source={pack.source}>
        <Mascot color="orange" shape="classic" size="small" />
        <Mascot color="sky" shape="sun" size="small" />
      </PackArt>
      <Text inline>{pack.name}</Text>
    </Stack>
  );
}

export interface IconsProps {
  /** O id do pacote em uso. */
  readonly icons: string;
  readonly onChoose: (icons: string) => void;
}

/**
 * A escolha do pacote de ícones: uma linha com o pacote em uso, que abre os do app e os de
 * `~/.verbo-ade/icons/`, cada um com uma amostra.
 */
export function IconsComponent({ icons, onChoose }: IconsProps): ReactElement | null {
  const text = useText();
  const packs = useIconPacks();
  const current = packs.find((pack) => pack.id === icons) ?? packs[0];
  if (!current) return null;
  return (
    <SettingRow description={text.iconsHint} title={text.icons}>
      <Dropdown
        items={packs.map((pack) => ({ id: pack.id, content: <Sample pack={pack} /> }))}
        label={text.icons}
        onChoose={onChoose}
        selected={current.id}
        value={<Sample pack={current} />}
      />
    </SettingRow>
  );
}
