import type { ReactElement } from 'react';
import type { Language } from '../../../../../shared/schemas/settings.schema';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../hooks/use-text.hook';

/** Os idiomas, cada um com o nome na própria língua. */
const LANGUAGES = [
  { id: 'en', name: 'English' },
  { id: 'pt', name: 'Português' },
] as const;

export interface SelectProps {
  readonly language: Language;
  readonly onChoose: (language: Language) => void;
}

/** A escolha do idioma da interface: uma linha com o idioma em uso, que abre a lista dos outros. */
export function SelectComponent({ language, onChoose }: SelectProps): ReactElement {
  const text = useText();
  const current = LANGUAGES.find((item) => item.id === language) ?? LANGUAGES[0];
  return (
    <SettingRow description={text.languageHint} title={text.language}>
      <Dropdown
        items={LANGUAGES.map((item) => ({ id: item.id, content: <Text inline>{item.name}</Text> }))}
        label={text.language}
        onChoose={(id) => onChoose(id === 'pt' ? 'pt' : 'en')}
        selected={current.id}
        value={<Text inline>{current.name}</Text>}
      />
    </SettingRow>
  );
}
