import { useState, type ReactElement } from 'react';
import { SectionHeader } from '../../../design-system/patterns/section-header.pattern';
import { Layout } from '../../../design-system/primitives/layout.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { Panel } from '../../../design-system/primitives/panel.primitive';
import { Sidebar } from '../../../design-system/primitives/sidebar.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { ThemesComponent } from '../../appearance/components/themes.component';
import { VersionsComponent } from '../../system/components/versions.component';
import { ConnectionsComponent } from './connections.component';

/** As páginas das configurações, na ordem da barra. */
const PAGES = [
  { id: 'connections', icon: 'connections', label: 'Conexões' },
  { id: 'appearance', icon: 'appearance', label: 'Aparência' },
] as const;

type Page = (typeof PAGES)[number];

export interface PanelProps {
  readonly theme: string;
  readonly onTheme: (theme: string) => void;
}

/** A seção Configurações: a barra das páginas (Conexões, Aparência) e a página aberta. */
export function PanelComponent({ theme, onTheme }: PanelProps): ReactElement {
  const [page, setPage] = useState<Page>(PAGES[0]);
  return (
    <Layout variant="workspace">
      <Sidebar label="Configurações">
        {PAGES.map((item) => (
          <NavItem
            active={item.id === page.id}
            icon={item.icon}
            key={item.id}
            label={item.label}
            onPress={() => setPage(item)}
          />
        ))}
        <Spacer />
        <VersionsComponent />
      </Sidebar>
      <Panel>
        <SectionHeader title={page.label} />
        {page.id === 'connections' && <ConnectionsComponent />}
        {page.id === 'appearance' && <ThemesComponent onChoose={onTheme} theme={theme} />}
      </Panel>
    </Layout>
  );
}
