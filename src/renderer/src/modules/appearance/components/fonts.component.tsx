import type { ReactElement } from 'react';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import { useFonts } from '../hooks/use-fonts.hook';

/** O id da opção da fonte padrão na lista (nenhuma família tem nome vazio). */
const DEFAULT = '';

export interface FontsProps {
  /** A família em uso; sem ela, a padrão. */
  readonly font: string | undefined;
  /** `null` é a fonte padrão. */
  readonly onChoose: (font: string | null) => void;
}

/** A escolha da fonte: uma linha com a fonte em uso, que abre a padrão e as instaladas no sistema. */
export function FontsComponent({ font, onChoose }: FontsProps): ReactElement {
  const text = useText();
  const fonts = useFonts();
  const items = [DEFAULT, ...fonts].map((family) => ({
    id: family,
    content: <Text inline>{family === DEFAULT ? text.fontDefault : family}</Text>,
  }));
  return (
    <SettingRow description={text.fontHint} title={text.font}>
      <Dropdown
        items={items}
        label={text.font}
        onChoose={(id) => onChoose(id === DEFAULT ? null : id)}
        selected={font ?? DEFAULT}
        value={<Text inline>{font ?? text.fontDefault}</Text>}
      />
    </SettingRow>
  );
}
