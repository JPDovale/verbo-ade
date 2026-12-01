import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { PreferencesState } from '../../appearance/hooks/use-preferences.hook';
import { PanelComponent } from './panel.component';

/** O que o processo principal responde quando a spec não diz outra coisa: nenhuma conta do GitHub. */
const QUIET: Record<string, unknown> = {
  'github:list': ok({ accounts: [] }),
  'settings:packs': ok({ packs: [] }),
};

/** A ponte de verdade, com o processo principal respondendo por canal (e anotando os canais). */
function mainAnswering(answers: Record<string, unknown>): string[] {
  const channels: string[] = [];
  const all = { ...QUIET, ...answers };
  window.verbo = bridgeOf(verboContracts, (channel) => {
    channels.push(channel);
    return Promise.resolve(all[channel]);
  });
  return channels;
}

/** A aparência em uso (Nord, a fonte padrão, inglês), anotando cada troca em `chosen`. */
function appearance(chosen: string[]): PreferencesState {
  return {
    theme: 'nord',
    font: undefined,
    language: 'en',
    icons: 'eclipse',
    settled: true,
    chooseIcons: (icons) => chosen.push(`icons:${icons}`),
    chooseTheme: (theme) => chosen.push(`theme:${theme}`),
    chooseFont: (font) => chosen.push(`font:${String(font)}`),
    chooseLanguage: (language) => chosen.push(`language:${language}`),
  };
}

/** As páginas da barra como quem usa o app as vê: o nome e se é a aberta. */
function pagesOf(container: HTMLElement) {
  const bar = within(container).getByRole('navigation', { name: 'Settings' });
  return Array.from(bar.querySelectorAll('button')).map((button) => ({
    label: button.textContent,
    current: button.getAttribute('aria-current'),
  }));
}

/** As partes da página aberta, na ordem: o texto de cada uma. */
function pageOf(container: HTMLElement) {
  const column = within(container).getByRole('main').firstElementChild;
  return Array.from(column?.children ?? []).map((part) => part.textContent);
}

const answers = { 'connections:list': ok({ connections: [] }) };

describe('PanelComponent', () => {
  test('[STPANC-BUS-U01] opens on Connections: the bar titled Settings with the pages, and the page named in the header', async () => {
    mainAnswering(answers);
    const { container } = render(<PanelComponent appearance={appearance([])} collapsed={false} />);
    const view = within(container);
    await view.findByText('Codex');
    expect(container.firstElementChild?.className).toBe(
      'flex shrink-0 overflow-hidden rounded-xl border-line bg-canvas transition-all duration-200 ease-out mr-2 w-80 border opacity-100',
    );
    expect(pagesOf(container)).toStrictEqual([
      { label: 'Connections', current: 'page' },
      { label: 'Appearance', current: null },
      { label: 'Machines', current: null },
    ]);
    const bar = view.getByRole('navigation');
    expect(
      Array.from(bar.firstElementChild?.children ?? []).map((part) => part.textContent),
    ).toStrictEqual(['SettingsConnectionsAppearanceMachines']);
    expect(view.getByRole('banner').textContent).toBe('Connections');
    expect(pageOf(container)).toStrictEqual([
      'Claude CodeConnectCodexConnectGitHubConnectThe account the agents use for pull requests, checks and issues.',
    ]);
  });

  test('[STPANC-BUS-U02] Appearance shows the theme dropdown, the one in use marked, and choosing one hands it to chooseTheme', async () => {
    mainAnswering(answers);
    const chosen: string[] = [];
    const { container } = render(
      <PanelComponent appearance={appearance(chosen)} collapsed={false} />,
    );
    const view = within(container);
    await view.findByText('Codex');
    fireEvent.click(view.getByText('Appearance'));
    expect(pagesOf(container)).toStrictEqual([
      { label: 'Connections', current: null },
      { label: 'Appearance', current: 'page' },
      { label: 'Machines', current: null },
    ]);
    expect(pageOf(container)).toHaveLength(1);
    expect(view.getByRole('banner').textContent).toBe('Appearance');
    fireEvent.click(view.getByRole('button', { name: 'Theme' }));
    expect(view.getByRole('button', { name: 'Nord' }).getAttribute('aria-pressed')).toBe('true');
    expect(view.queryByText('Codex')).toBe(null);
    fireEvent.click(view.getByText('Dracula'));
    expect(chosen).toStrictEqual(['theme:dracula']);
  });

  test('[STPANC-BUS-U03] going back to Connections shows the harnesses again', async () => {
    mainAnswering(answers);
    const { container } = render(<PanelComponent appearance={appearance([])} collapsed={false} />);
    const view = within(container);
    fireEvent.click(view.getByText('Appearance'));
    fireEvent.click(view.getAllByText('Connections')[0] ?? container);
    await view.findByText('Codex');
    expect(view.queryByText('Nord')).toBe(null);
    expect(pageOf(container)).toStrictEqual([
      'Claude CodeConnectCodexConnectGitHubConnectThe account the agents use for pull requests, checks and issues.',
    ]);
  });

  test('[STPANC-BUS-U04] Appearance is a card with the theme, the icons, the font and the language, each handing its choice on', () => {
    mainAnswering(answers);
    const chosen: string[] = [];
    const { container } = render(
      <PanelComponent appearance={appearance(chosen)} collapsed={false} />,
    );
    const view = within(container);
    fireEvent.click(view.getByText('Appearance'));
    const card =
      within(container).getByRole('main').firstElementChild?.firstElementChild?.children[0];
    expect(Array.from(card?.children ?? []).map((row) => row.textContent)).toStrictEqual([
      'ThemeThe colours of the whole app.Nord',
      'IconsHow agents and providers are drawn. Add your own in ~/.verbo-ade/icons.Eclipse',
      'FontThe typeface of the whole app, from the ones installed.Geist (default)',
      'LanguageThe language of the interface.English',
    ]);
    fireEvent.click(view.getByRole('button', { name: 'Font' }));
    fireEvent.click(view.getByRole('button', { name: 'Geist (default)' }));
    fireEvent.click(view.getByRole('button', { name: 'Language' }));
    fireEvent.click(view.getByText('Português'));
    expect(chosen).toStrictEqual(['font:null', 'language:pt']);
  });

  test('[STPANC-BUS-U05] collapsed, only the window of the page shows', async () => {
    mainAnswering(answers);
    const { container } = render(<PanelComponent appearance={appearance([])} collapsed />);
    const view = within(container);
    await view.findByText('Codex');
    expect(view.queryByRole('navigation')).toBe(null);
    expect(view.getByRole('banner').textContent).toBe('Connections');
  });

  test('[STPANC-BUS-U06] the MCP servers of an account open in a window beside the connections, and close', async () => {
    mainAnswering({
      'connections:list': ok({
        connections: [
          { id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' },
        ],
      }),
      'connections:status': ok({ id: 'claude-casa', signedIn: true, detail: 'Logado.' }),
      'connections:mcps': ok({ id: 'claude-casa', servers: [] }),
    });
    const { container } = render(<PanelComponent appearance={appearance([])} collapsed={false} />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'MCP servers' }));
    expect((await view.findByText('MCP · Casa')).tagName).toBe('SPAN');
    expect((await view.findByText('No MCP server connected yet')).tagName).toBe('P');
    const windows = view.getAllByRole('banner').map((header) => header.textContent);
    expect(windows).toStrictEqual(['Connections', 'MCP · Casa']);
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(view.queryByText('MCP · Casa')).toBeNull();
  });

  test('[STPANC-BUS-U07] Machines lists the known servers, this machine first, in the page window', async () => {
    mainAnswering({
      ...answers,
      'servers:list': ok({
        active: 'local',
        servers: [
          {
            id: 'local',
            name: 'Esta máquina',
            address: null,
            state: 'offline',
            info: null,
            error: 'Sem servidor.',
          },
        ],
      }),
    });
    const { container } = render(<PanelComponent appearance={appearance([])} collapsed={false} />);
    const view = within(container);
    fireEvent.click(view.getByText('Machines'));
    expect((await view.findByText('This machine')).tagName).toBe('SPAN');
    expect(view.getByRole('banner').textContent).toBe('Machines');
    expect(view.getByText('Sem servidor.').tagName).toBe('P');
    expect(view.queryByText('Server in use')).toBe(null);
  });

  test('[STPANC-BUS-U08] connecting GitHub opens a window beside with the code to type on its page; closing gives up the login', async () => {
    const channels = mainAnswering({
      ...answers,
      'github:login': ok({
        id: 'github-t1',
        url: 'https://github.com/login/device',
        code: 'ABCD-1234',
      }),
      'github:finish': new Promise(() => {}),
      'github:cancel': ok({ id: 'github-t1' }),
    });
    const { container } = render(<PanelComponent appearance={appearance([])} collapsed={false} />);
    const view = within(container);
    await view.findByText('GitHub');
    const [, , connectGithub] = view.getAllByRole('button', { name: 'Connect' });
    fireEvent.click(connectGithub ?? container);
    expect((await view.findByText('ABCD-1234')).tagName).toBe('P');
    expect(view.getAllByRole('banner').map((header) => header.textContent)).toStrictEqual([
      'Connections',
      'Connect to GitHub',
    ]);
    expect(view.getByRole('link', { name: 'Open GitHub' }).getAttribute('href')).toBe(
      'https://github.com/login/device',
    );
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(view.queryByText('ABCD-1234')).toBeNull();
    expect(channels.filter((channel) => channel.startsWith('github:'))).toStrictEqual([
      'github:list',
      'github:login',
      'github:finish',
      'github:cancel',
    ]);
  });
});
