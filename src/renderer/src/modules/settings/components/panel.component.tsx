import { useState, type ReactElement } from 'react';
import { Window } from '../../../design-system/patterns/window.pattern';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { Sidebar } from '../../../design-system/primitives/sidebar.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { FontsComponent } from '../../appearance/components/fonts.component';
import { ThemesComponent } from '../../appearance/components/themes.component';
import type { PreferencesState } from '../../appearance/hooks/use-preferences.hook';
import { SelectComponent as LanguageSelect } from '../../language/components/select.component';
import { useText } from '../../language/hooks/use-text.hook';
import { ConnectionsComponent } from './connections.component';

/** As páginas das configurações, na ordem da barra (o nome de cada uma vem dos textos). */
const PAGES = [
  { id: 'connections', icon: 'connections' },
  { id: 'appearance', icon: 'appearance' },
] as const;

type Page = (typeof PAGES)[number];

export interface PanelProps {
  readonly appearance: PreferencesState;
  /** A barra lateral está recolhida: só a janela da página aparece. */
  readonly collapsed: boolean;
}

/** A seção Configurações: a barra das páginas (Conexões, Aparência), que pode ser recolhida, e a página aberta numa janela. */
export function PanelComponent({ appearance, collapsed }: PanelProps): ReactElement {
  const text = useText();
  const [page, setPage] = useState<Page>(PAGES[0]);
  return (
    <>
      {!collapsed && (
        <Sidebar label={text.settings}>
          <NavSection title={text.settings}>
            {PAGES.map((item) => (
              <NavItem
                active={item.id === page.id}
                icon={item.icon}
                key={item.id}
                label={text[item.id]}
                onPress={() => setPage(item)}
              />
            ))}
          </NavSection>
        </Sidebar>
      )}
      <Window
        header={
          <>
            <Icon name={page.icon} size="small" tone="faint" />
            <Text inline>{text[page.id]}</Text>
          </>
        }
      >
        {page.id === 'connections' && <ConnectionsComponent />}
        {page.id === 'appearance' && (
          <Card>
            <ThemesComponent onChoose={appearance.chooseTheme} theme={appearance.theme} />
            <FontsComponent font={appearance.font} onChoose={appearance.chooseFont} />
            <LanguageSelect language={appearance.language} onChoose={appearance.chooseLanguage} />
          </Card>
        )}
      </Window>
    </>
  );
}
