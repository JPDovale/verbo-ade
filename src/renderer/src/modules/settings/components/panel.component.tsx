import { useState, type ReactElement } from 'react';
import { Window } from '../../../design-system/patterns/window.pattern';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Layout } from '../../../design-system/primitives/layout.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import type { Connection, Provider } from '../../../../../shared/schemas/connection.schema';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { Sidebar } from '../../../design-system/primitives/sidebar.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { FontsComponent } from '../../appearance/components/fonts.component';
import { GlassComponent } from '../../appearance/components/glass.component';
import { ThemesComponent } from '../../appearance/components/themes.component';
import type { PreferencesState } from '../../appearance/hooks/use-preferences.hook';
import { SelectComponent as LanguageSelect } from '../../language/components/select.component';
import { useRuntimeLabel } from '../../agents/hooks/use-runtime-label.hook';
import { FocusModeComponent } from '../../agents/components/focus-mode.component';
import { RecordingsComponent } from '../../transcription/components/recordings.component';
import { LinkComponent } from '../../machines/components/link.component';
import { ListComponent, type ListProps } from '../../machines/components/list.component';
import { useLink, type Link } from '../../machines/hooks/use-link.hook';
import { useText } from '../../language/hooks/use-text.hook';
import { useConnect, type Connect } from '../hooks/use-connect.hook';
import { useConnections } from '../hooks/use-connections.hook';
import { useCodeHost, type CodeHostConnection } from '../hooks/use-code-host.hook';
import { ConnectStepComponent } from './connect-step.component';
import { ConnectionsComponent } from './connections.component';
import { CodeHostStepComponent } from './code-host-step.component';
import { CodeHostComponent } from './code-host.component';
import { McpsComponent } from './mcps.component';
import { ChangelogComponent } from './changelog.component';
import { MachineComponent } from './machine.component';
import { UsageComponent } from './usage.component';
import { useWording } from '../hooks/use-wording.hook';

/** As páginas das configurações, na ordem da barra (o nome de cada uma vem dos textos). */
const PAGES = [
  { id: 'connections', icon: 'connections' },
  { id: 'usage', icon: 'usage' },
  { id: 'machine', icon: 'queued' },
  { id: 'machines', icon: 'machines' },
  { id: 'appearance', icon: 'appearance' },
  { id: 'transcription', icon: 'transcription' },
  { id: 'changelog', icon: 'changelog' },
] as const;

type Page = (typeof PAGES)[number];

/**
 * As páginas que são da máquina em foco (as contas, o uso e os limites dela); as outras são deste
 * aparelho, seja qual for a máquina em foco.
 */
const FOCUSED: readonly Page['id'][] = ['connections', 'usage', 'machine'];

/** As páginas que se desenham sozinhas, sem nada do painel. */
const PLAIN: Partial<Record<Page['id'], () => ReactElement>> = {
  usage: UsageComponent,
  machine: MachineComponent,
  transcription: RecordingsComponent,
  changelog: ChangelogComponent,
};

/** Sem as máquinas (o painel montado sem elas): nenhuma a listar, e nada a ligar. */
const NO_MACHINES: ListProps['machines'] = {
  status: 'unavailable',
  list: [],
  several: false,
  reload: () => {},
};

export interface PanelProps {
  readonly appearance: PreferencesState;
  /** A barra lateral está recolhida: só a janela da página aparece. */
  readonly collapsed: boolean;
  /**
   * As máquinas desta interface, para a página delas; com remotas ligadas e a em foco dita, as
   * páginas que são dela dizem de qual máquina são.
   */
  readonly machines?:
    (ListProps['machines'] & { readonly focused?: string | undefined }) | undefined;
  /**
   * Um pedido de fora para abrir uma página (a das máquinas, pelo toque numa aba de uma máquina sem
   * conexão): cada pedido novo (outro objeto) leva a ela, mesmo com o painel já aberto em outra.
   */
  readonly open?: { readonly page: Page['id'] } | undefined;
}

/** A página aberta: a primeira, ou a pedida de fora; um pedido novo troca para a dele. */
function usePage(open: PanelProps['open']): readonly [Page, (page: Page) => void] {
  const asked = PAGES.find((item) => item.id === open?.page);
  const [page, setPage] = useState<Page>(asked ?? PAGES[0]);
  const [answered, setAnswered] = useState(open);
  if (open !== answered) {
    setAnswered(open);
    if (asked !== undefined) setPage(asked);
  }
  return [page, setPage];
}

/** O cabeçalho da janela de conexão: a marca do harness, o título e o botão de fechar. */
function ConnectHeading({
  provider,
  onClose,
}: {
  readonly provider: Provider;
  readonly onClose: () => void;
}): ReactElement {
  const text = useText();
  const { nameOf } = useRuntimeLabel();
  return (
    <>
      <Brand name={provider} size="small" />
      <Text inline>{text.connectTo(nameOf(provider))}</Text>
      <Spacer />
      <IconButton icon="close" label={text.close} onPress={onClose} shape="tiny" />
    </>
  );
}

/** O cabeçalho da janela de conectar à hospedagem do código: a marca, o título e o botão de fechar. */
function CodeHostHeading({
  connection,
}: {
  readonly connection: CodeHostConnection;
}): ReactElement {
  const text = useText();
  const wording = useWording();
  const { host, close: onClose } = connection;
  return (
    <>
      {host && <Brand name={host.id} size="small" />}
      <Text inline>{wording.connectTo(host?.label ?? '')}</Text>
      <Spacer />
      <IconButton icon="close" label={text.close} onPress={onClose} shape="tiny" />
    </>
  );
}

/** O cabeçalho da janela dos MCPs de uma conta: a marca, o título e o botão de fechar. */
function McpsHeading({
  connection,
  onClose,
}: {
  readonly connection: Connection;
  readonly onClose: () => void;
}): ReactElement {
  const text = useText();
  const wording = useWording();
  return (
    <>
      <Brand name={connection.provider} size="small" />
      <Text inline>{wording.mcpsOf(connection.label)}</Text>
      <Spacer />
      <IconButton icon="close" label={text.close} onPress={onClose} shape="tiny" />
    </>
  );
}

/**
 * De qual máquina é a página aberta, no cabeçalho dela: só com máquinas remotas ligadas, e só nas
 * páginas que são da máquina em foco (quem liga uma conta precisa saber em qual máquina a liga).
 */
function Where({
  page,
  machines,
}: {
  readonly page: Page;
  readonly machines: NonNullable<PanelProps['machines']>;
}): ReactElement | null {
  const wording = useWording();
  const focused = machines.list.find((machine) => machine.id === machines.focused);
  if (!machines.several || focused === undefined || !FOCUSED.includes(page.id)) return null;
  return (
    <Text inline size="small" tone="faint">
      {wording.onMachine(focused.name)}
    </Text>
  );
}

/** A página Aparência: o tema, a fonte, o idioma, o modo foco e o vidro, num cartão. */
function Appearance({ appearance }: Pick<PanelProps, 'appearance'>): ReactElement {
  return (
    <Card>
      <ThemesComponent onChoose={appearance.chooseTheme} theme={appearance.theme} />
      <FontsComponent font={appearance.font} onChoose={appearance.chooseFont} />
      <LanguageSelect language={appearance.language} onChoose={appearance.chooseLanguage} />
      <FocusModeComponent />
      <GlassComponent
        backdrop={appearance.backdrop}
        glass={appearance.glass}
        onBackdrop={appearance.chooseBackdrop}
        onChoose={appearance.chooseGlass}
        onPreview={appearance.previewGlass}
        onWallpaper={appearance.pickWallpaper}
      />
    </Card>
  );
}

/**
 * As janelas que abrem ao lado da página: o fluxo de ligar uma máquina, o login de uma conta (de um
 * harness ou da hospedagem do código) e os servidores MCP de uma conta.
 */
function Sides({
  page,
  link,
  connect,
  codeHost,
  mcps,
  onCloseMcps,
}: {
  readonly page: Page;
  readonly link: Link;
  readonly connect: Connect;
  readonly codeHost: CodeHostConnection;
  /** A conta cujos MCPs estão abertos, se alguma. */
  readonly mcps: Connection | undefined;
  readonly onCloseMcps: () => void;
}): ReactElement {
  return (
    <>
      {page.id === 'machines' && <LinkComponent link={link} />}
      {connect.state.step !== 'closed' && (
        <Window
          header={<ConnectHeading onClose={connect.close} provider={connect.state.provider} />}
        >
          <ConnectStepComponent connect={connect} />
        </Window>
      )}
      {codeHost.flow.step !== 'closed' && (
        <Window header={<CodeHostHeading connection={codeHost} />}>
          <CodeHostStepComponent connection={codeHost} />
        </Window>
      )}
      {mcps && (
        <Window header={<McpsHeading connection={mcps} onClose={onCloseMcps} />}>
          <McpsComponent host={codeHost.host} id={mcps.id} key={mcps.id} />
        </Window>
      )}
    </>
  );
}

/**
 * A seção Configurações: a barra das páginas (Conexões, Uso, Máquina, Máquinas, Aparência, Transcrição, Novidades), que pode ser recolhida, a página
 * aberta numa janela e, conectando uma conta (de um harness ou da hospedagem do código), uma janela nova ao lado
 * com o login; os servidores MCP de uma conta e o fluxo de ligar uma máquina também abrem ao lado.
 */
export function PanelComponent({
  appearance,
  collapsed,
  machines = NO_MACHINES,
  open,
}: PanelProps): ReactElement {
  const text = useText();
  const [page, setPage] = usePage(open);
  const link = useLink(machines.reload);
  const connections = useConnections();
  const all = connections.state.status === 'ready' ? connections.state.connections : [];
  const connect = useConnect(all, () => void connections.reload());
  const codeHost = useCodeHost();
  const [mcps, setMcps] = useState<Connection | undefined>();
  const opened = all.find((connection) => connection.id === mcps?.id);
  const Plain = PLAIN[page.id];
  return (
    <>
      <Sidebar collapsed={collapsed} label={text.settings}>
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
      <Layout variant="tiles">
        <Window
          header={
            <>
              <Icon name={page.icon} size="small" tone="faint" />
              <Text inline>{text[page.id]}</Text>
              <Where machines={machines} page={page} />
            </>
          }
        >
          {page.id === 'connections' && (
            <Stack align="stretch" gap="small">
              <ConnectionsComponent connect={connect} connections={connections} onMcps={setMcps} />
              <CodeHostComponent connection={codeHost} />
            </Stack>
          )}
          {page.id === 'appearance' && <Appearance appearance={appearance} />}
          {page.id === 'machines' && <ListComponent link={link} machines={machines} />}
          {Plain && <Plain />}
        </Window>
        <Sides
          codeHost={codeHost}
          connect={connect}
          link={link}
          mcps={page.id === 'connections' ? opened : undefined}
          onCloseMcps={() => setMcps(undefined)}
          page={page}
        />
      </Layout>
    </>
  );
}
