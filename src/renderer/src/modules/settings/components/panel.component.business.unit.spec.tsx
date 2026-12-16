import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { PreferencesState } from '../../appearance/hooks/use-preferences.hook';
import { PanelComponent, type PanelProps } from './panel.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';

/** O que o processo principal responde quando a spec não diz outra coisa: nenhuma conta do GitHub. */
const QUIET: Record<string, unknown> = {
  'code-host:describe': ok({ id: 'github', label: 'GitHub', mcp: null }),
  'code-host:list': ok({ accounts: [] }),
};

/** A ponte de verdade, com o processo principal respondendo por canal (e anotando os canais). */
function mainAnswering(answers: Record<string, unknown>): string[] {
  const channels: string[] = [];
  const all = { ...HARNESSES, ...QUIET, ...answers };
  window.verbo = bridgeOf(
    verboContracts,
    ScriptedMock.answering((channel) => {
      channels.push(channel);
      return Promise.resolve(all[channel]);
    }),
  );
  return channels;
}

/** A aparência em uso (Nord, a fonte padrão, inglês, o vidro padrão sobre a ASCII art), anotando cada troca em `chosen`. */
function appearance(chosen: string[]): PreferencesState {
  return {
    theme: 'nord',
    font: undefined,
    language: 'en',
    settled: true,
    chooseTheme: (theme) => chosen.push(`theme:${theme}`),
    chooseFont: (font) => chosen.push(`font:${String(font)}`),
    chooseLanguage: (language) => chosen.push(`language:${language}`),
    glass: { transparency: 55, blur: 60 },
    backdrop: 'ascii',
    previewGlass: (glass) => chosen.push(`preview:${String(glass.transparency)}`),
    chooseGlass: (glass) => chosen.push(`glass:${String(glass.transparency)}`),
    chooseBackdrop: (backdrop) => chosen.push(`backdrop:${backdrop}`),
    wallpaper: undefined,
    pickWallpaper: (wallpaper) => chosen.push(`wallpaper:${wallpaper.mediaType}`),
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

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

describe('PanelComponent', () => {
  test('[STPANC-BUS-U01] opens on Connections: the bar titled Settings with the pages, and the page named in the header', async () => {
    mainAnswering(answers);
    const { container } = render(<PanelComponent appearance={appearance([])} collapsed={false} />);
    const view = within(container);
    await view.findByText('Codex');
    expect(container.firstElementChild?.className).toBe(
      'flex shrink-0 overflow-hidden transition-all duration-200 ease-out mr-2 w-80 opacity-100',
    );
    expect(pagesOf(container)).toStrictEqual([
      { label: 'Connections', current: 'page' },
      { label: 'Usage', current: null },
      { label: 'Machine', current: null },
      { label: 'Machines', current: null },
      { label: 'Appearance', current: null },
      { label: 'Transcription', current: null },
      { label: "What's new", current: null },
    ]);
    const bar = view.getByRole('navigation');
    expect(
      Array.from(bar.firstElementChild?.children ?? []).map((part) => part.textContent),
    ).toStrictEqual(["SettingsConnectionsUsageMachineMachinesAppearanceTranscriptionWhat's new"]);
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
      { label: 'Usage', current: null },
      { label: 'Machine', current: null },
      { label: 'Machines', current: null },
      { label: 'Appearance', current: 'page' },
      { label: 'Transcription', current: null },
      { label: "What's new", current: null },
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

  test('[STPANC-BUS-U04] Appearance is a card with the theme, the font, the language, the glass and the backdrop (no icon packs), each handing its choice on', () => {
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
      'FontThe typeface of the whole app, from the ones installed.Geist (default)',
      'LanguageThe language of the interface.English',
      'Focus modeOne chat at a time fills the whole area, without splitting the screen; switch from the sidebar or the tabs.',
      'GlassHow the windows let the background of the app through.Liquid Glass (default)',
      'TransparencyHow much of the background shows through the windows.55%',
      'BlurHow blurred the background looks behind the windows.60%',
      'BackgroundWhat sits behind the windows: the pulsar, an image of yours or the theme colour.Pulsar in ASCII art (animated)',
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

  test('[STPANC-BUS-U08] connecting GitHub opens a window beside with the code to type on its page; closing gives up the login', async () => {
    const channels = mainAnswering({
      ...answers,
      'code-host:login': ok({
        id: 'github-t1',
        url: 'https://github.com/login/device',
        code: 'ABCD-1234',
      }),
      'code-host:finish': new Promise(() => {}),
      'code-host:cancel': ok({ id: 'github-t1' }),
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
    expect(channels.filter((channel) => channel.startsWith('code-host:'))).toStrictEqual([
      'code-host:describe',
      'code-host:list',
      'code-host:login',
      'code-host:finish',
      'code-host:cancel',
    ]);
  });

  test('[STPANC-BUS-U09] Usage shows the plan of each account and the tokens of the period, read for the time zone of the machine', async () => {
    const calls: { readonly channel: string; readonly input: unknown }[] = [];
    const all: Record<string, unknown> = {
      ...HARNESSES,
      ...QUIET,
      ...answers,
      'connections:usage': ok({ accounts: [] }),
      'tokens:summary': ok({
        total: { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 },
        days: [],
        accounts: [],
        agents: [],
        models: [],
        projects: [],
      }),
    };
    window.verbo = bridgeOf(
      verboContracts,
      ScriptedMock.answering((channel, input) => {
        calls.push({ channel, input });
        return Promise.resolve(all[channel]);
      }),
    );
    const { container } = render(<PanelComponent appearance={appearance([])} collapsed={false} />);
    const view = within(container);
    fireEvent.click(view.getByText('Usage'));
    expect(view.getByRole('banner').textContent).toBe('Usage');
    expect((await view.findByText('No tokens recorded in this period.')).tagName).toBe('P');
    expect(view.getByText('No connected account reports its plan usage.').tagName).toBe('P');
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(calls.filter(({ channel }) => channel === 'tokens:summary')).toStrictEqual([
      { channel: 'tokens:summary', input: { days: 30, timeZone } },
    ]);
  });

  test('[STPANC-BUS-U10] the focus mode is a switch of Appearance only, and turning it on is kept on this device', async () => {
    localStorage.clear();
    mainAnswering(answers);
    const { container } = render(<PanelComponent appearance={appearance([])} collapsed={false} />);
    const view = within(container);
    await view.findByText('Codex');
    expect(view.queryByRole('switch', { name: 'Focus mode' })).toBe(null);
    fireEvent.click(view.getByText('Appearance'));
    const toggle = view.getByRole('switch', { name: 'Focus mode' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(localStorage.getItem('verbo-ade.focus-mode')).toBe('on');
    fireEvent.click(view.getAllByText('Connections')[0] ?? container);
    await view.findByText('Codex');
    expect(view.queryByRole('switch', { name: 'Focus mode' })).toBe(null);
  });

  test('[STPANC-BUS-U11] Machines lists this machine and the remote ones given; adding one opens the steps in a window beside, which tests the address over ssh and adds the machine', async () => {
    const channels = mainAnswering({
      ...answers,
      'remotes:probe': ok({
        outcome: 'ready',
        detail: '',
        keys: [],
        changed: false,
        server: { id: 'srv-2', name: 'fazenda', version: '0.0.6', build: 'abc' },
      }),
      'remotes:add': ok({
        id: 'fazenda',
        name: 'Fazenda',
        host: 'fazenda.local',
        user: null,
        port: null,
      }),
    });
    const reloads: string[] = [];
    const machines: NonNullable<PanelProps['machines']> = {
      status: 'ready',
      list: [
        {
          id: 'local',
          name: 'notebook',
          local: true,
          address: null,
          state: 'connected',
          error: null,
          server: { id: 'srv-1', name: 'notebook', version: '0.0.6', build: 'abc' },
        },
      ],
      several: false,
      reload: () => reloads.push('reload'),
    };
    const { container } = render(
      <PanelComponent appearance={appearance([])} collapsed={false} machines={machines} />,
    );
    const view = within(container);
    await view.findByText('Codex');
    fireEvent.click(view.getByText('Machines'));
    expect(view.getByRole('banner').textContent).toBe('Machines');
    expect(view.getByText('This machine').tagName).toBe('SPAN');
    expect(view.getByText('No remote machine linked yet.').tagName).toBe('P');
    expect(view.getAllByRole('banner')).toHaveLength(1);
    fireEvent.click(view.getByText('Add a machine', { selector: 'button' }));
    expect(view.getAllByRole('banner').map((header) => header.textContent)).toStrictEqual([
      'Machines',
      'Add a machine',
    ]);
    fireEvent.change(view.getByRole('textbox', { name: 'Name' }), { target: { value: 'Fazenda' } });
    fireEvent.change(view.getByRole('textbox', { name: 'Host' }), {
      target: { value: 'fazenda.local' },
    });
    fireEvent.click(view.getByText('Test'));
    await view.findByText('The server answered: fazenda, version 0.0.6.');
    fireEvent.click(view.getByText('Add'));
    await waitFor(() => expect(view.getAllByRole('banner')).toHaveLength(1));
    expect(reloads).toStrictEqual(['reload']);
    expect(channels.filter((channel) => channel.startsWith('remotes:'))).toStrictEqual([
      'remotes:probe',
      'remotes:add',
    ]);
    fireEvent.click(view.getByText('Add a machine', { selector: 'button' }));
    fireEvent.click(view.getByText('Appearance'));
    expect(view.getAllByRole('banner').map((header) => header.textContent)).toStrictEqual([
      'Appearance',
    ]);
  });

  test('[STPANC-BUS-U12] a request from outside opens on the page of the machines, and a new one goes back to it even with the panel on another page; with no machines given, the page says linking is done from the desktop app', async () => {
    mainAnswering(answers);
    const first = { page: 'machines' } as const;
    const { container, rerender } = render(
      <PanelComponent appearance={appearance([])} collapsed={false} open={first} />,
    );
    const view = within(container);
    expect(view.getByRole('banner').textContent).toBe('Machines');
    expect(view.getByText('Machines can only be linked from the desktop app.').tagName).toBe('P');
    expect(view.queryByText('Add a machine')).toBe(null);
    fireEvent.click(view.getByText('Appearance'));
    expect(view.getByRole('banner').textContent).toBe('Appearance');
    rerender(<PanelComponent appearance={appearance([])} collapsed={false} open={first} />);
    expect(view.getByRole('banner').textContent).toBe('Appearance');
    rerender(
      <PanelComponent appearance={appearance([])} collapsed={false} open={{ page: 'machines' }} />,
    );
    expect(view.getByRole('banner').textContent).toBe('Machines');
    await view.findByText('Machines can only be linked from the desktop app.');
  });

  test('[STPANC-BUS-U13] with remote machines, the pages that belong to the machine in focus say which machine in the header; the ones of this device say nothing, and neither does any page with only the local machine', async () => {
    mainAnswering(answers);
    const here = {
      id: 'local',
      name: 'notebook',
      local: true,
      address: null,
      state: 'connected',
      error: null,
      server: { id: 'srv-1', name: 'notebook', version: '0.0.6', build: 'abc' },
    } as const;
    const fleet: NonNullable<PanelProps['machines']> = {
      status: 'ready',
      list: [
        here,
        { ...here, id: 'fazenda', name: 'Fazenda', local: false, address: 'ana@fazenda' },
      ],
      several: true,
      focused: 'fazenda',
      reload: () => {},
    };
    const { container, rerender } = render(
      <PanelComponent appearance={appearance([])} collapsed={false} machines={fleet} />,
    );
    const view = within(container);
    await view.findByText('Codex');
    expect(view.getByRole('banner').textContent).toBe('Connectionson Fazenda');
    expect(view.getByText('on Fazenda').className).toBe('min-w-0 truncate text-xs text-faint');
    fireEvent.click(view.getByText('Machine'));
    expect(view.getByRole('banner').textContent).toBe('Machineon Fazenda');
    fireEvent.click(view.getByText('Machines'));
    expect(view.getByRole('banner').textContent).toBe('Machines');
    fireEvent.click(view.getByText('Appearance'));
    expect(view.getByRole('banner').textContent).toBe('Appearance');
    fireEvent.click(view.getByText('Connections'));
    rerender(
      <PanelComponent
        appearance={appearance([])}
        collapsed={false}
        machines={{ ...fleet, focused: 'local' }}
      />,
    );
    expect(view.getByRole('banner').textContent).toBe('Connectionson notebook');
    rerender(
      <PanelComponent
        appearance={appearance([])}
        collapsed={false}
        machines={{ ...fleet, list: [here], several: false, focused: 'local' }}
      />,
    );
    expect(view.getByRole('banner').textContent).toBe('Connections');
  });
});
