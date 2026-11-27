import type { ReactElement } from 'react';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Swatch } from '../../../design-system/primitives/swatch.primitive';
import { useText } from '../../language/hooks/use-text.hook';

/** Os temas do app (as cores de cada um estão em tokens.css): os do Verbo ADE primeiro (o escuro é o padrão), depois os outros, dos escuros aos claros. */
const THEMES = [
  { id: 'verbo-dark', name: 'Verbo Dark' },
  { id: 'verbo-light', name: 'Verbo Light' },
  { id: 'tomorrow-night', name: 'Tomorrow Night' },
  { id: 'github-dark', name: 'GitHub Dark' },
  { id: 'dark-modern', name: 'Dark Modern' },
  { id: 'one-dark', name: 'One Dark' },
  { id: 'dracula', name: 'Dracula' },
  { id: 'monokai', name: 'Monokai' },
  { id: 'solarized-dark', name: 'Solarized Dark' },
  { id: 'nord', name: 'Nord' },
  { id: 'gruvbox-dark', name: 'Gruvbox Dark' },
  { id: 'tokyo-night', name: 'Tokyo Night' },
  { id: 'catppuccin-mocha', name: 'Catppuccin Mocha' },
  { id: 'rose-pine', name: 'Rosé Pine' },
  { id: 'kanagawa', name: 'Kanagawa' },
  { id: 'everforest', name: 'Everforest' },
  { id: 'night-owl', name: 'Night Owl' },
  { id: 'palenight', name: 'Palenight' },
  { id: 'ayu-dark', name: 'Ayu Dark' },
  { id: 'cobalt2', name: 'Cobalt2' },
  { id: 'synthwave', name: "Synthwave '84" },
  { id: 'horizon', name: 'Horizon' },
  { id: 'github-light', name: 'GitHub Light' },
  { id: 'light-modern', name: 'Light Modern' },
  { id: 'solarized-light', name: 'Solarized Light' },
  { id: 'gruvbox-light', name: 'Gruvbox Light' },
  { id: 'catppuccin-latte', name: 'Catppuccin Latte' },
  { id: 'ayu-light', name: 'Ayu Light' },
] as const;

export interface ThemesProps {
  readonly theme: string;
  readonly onChoose: (theme: string) => void;
}

/** A escolha do tema: uma linha com o tema em uso, que abre a lista de todos, cada um com a sua amostrinha. */
export function ThemesComponent({ theme, onChoose }: ThemesProps): ReactElement {
  const text = useText();
  const current = THEMES.find((item) => item.id === theme) ?? THEMES[0];
  return (
    <SettingRow description={text.themeHint} title={text.theme}>
      <Dropdown
        items={THEMES.map((item) => ({
          id: item.id,
          content: <Swatch name={item.name} theme={item.id} />,
        }))}
        label={text.theme}
        onChoose={onChoose}
        selected={current.id}
        value={<Swatch name={current.name} theme={current.id} />}
      />
    </SettingRow>
  );
}
