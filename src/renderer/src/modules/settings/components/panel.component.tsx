import { useState, type ReactElement } from 'react';
import { SectionHeader } from '../../../design-system/patterns/section-header.pattern';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Layout } from '../../../design-system/primitives/layout.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { Panel } from '../../../design-system/primitives/panel.primitive';
import { Sidebar } from '../../../design-system/primitives/sidebar.primitive';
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
}

/** A seção Configurações: a barra das páginas (Conexões, Aparência) e a página aberta. */
export function PanelComponent({ appearance }: PanelProps): ReactElement {
  const text = useText();
  const [page, setPage] = useState<Page>(PAGES[0]);
  return (
    <Layout variant="workspace">
      <Sidebar label={text.settings}>
        {PAGES.map((item) => (
          <NavItem
            active={item.id === page.id}
            icon={item.icon}
            key={item.id}
            label={text[item.id]}
            onPress={() => setPage(item)}
          />
        ))}
      </Sidebar>
      <Panel>
        <SectionHeader title={text[page.id]} />
        {page.id === 'connections' && <ConnectionsComponent />}
        {page.id === 'appearance' && (
          <Card>
            <ThemesComponent onChoose={appearance.chooseTheme} theme={appearance.theme} />
            <FontsComponent font={appearance.font} onChoose={appearance.chooseFont} />
            <LanguageSelect language={appearance.language} onChoose={appearance.chooseLanguage} />
          </Card>
        )}
      </Panel>
    </Layout>
  );
}
