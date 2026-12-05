import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { McpsComponent } from './mcps.component';

/** A hospedagem do código como o adapter do GitHub a declara, com o servidor MCP dela. */
const GITHUB = { id: 'github', label: 'GitHub', mcp: 'https://api.githubcopilot.com/mcp/' };

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

const PLAYWRIGHT = {
  name: 'playwright',
  transport: 'stdio' as const,
  command: 'npx',
  args: ['@playwright/mcp@latest'],
  env: {},
};

/** A ponte, com os servidores dados (o `configure` devolve o que recebe); anota cada chamada. */
function mainWith(servers: readonly unknown[]): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    const answers: Record<string, unknown> = {
      'connections:mcps': ok({ id: 'claude-casa', servers }),
      'connections:configure': ok(input),
      'connections:tools': ok({
        id: 'claude-casa',
        servers: [{ server: 'playwright', status: 'connected', tools: [{ name: 'click' }] }],
      }),
    };
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

describe('McpsComponent', () => {
  test('[STMCPC-BUS-U01] without servers: an invitation, the catalog in sections to connect from, and Add via HTTP discreet in the corner', async () => {
    document.documentElement.lang = 'en';
    mainWith([]);
    const { container } = render(<McpsComponent host={GITHUB} id="claude-casa" />);
    const view = within(container);
    expect((await view.findByText('No MCP server connected yet')).tagName).toBe('P');
    expect(view.queryByRole('button', { name: 'Check' })).toBe(null);
    expect(view.getAllByRole('button', { name: 'Connect' })).toHaveLength(11);
    expect(view.getByText('Context7').closest('section')?.textContent).toBe(
      'Context7Up-to-date documentation of libraries and frameworks.Connect',
    );
    expect(view.getByText('Design').className).toBe('text-xs text-muted');
    fireEvent.click(view.getByRole('button', { name: 'Add via HTTP' }));
    expect(view.getByLabelText('URL').tagName).toBe('INPUT');
    expect(view.queryByRole('button', { name: 'Add via HTTP' })).toBe(null);
    expect(view.queryByRole('button', { name: 'Add a local command' })).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(view.getByRole('button', { name: 'Add a local command' }));
    expect(view.getByLabelText('Command').tagName).toBe('INPUT');
    expect(view.queryByLabelText('URL')).toBe(null);
  });

  test('[STMCPC-BUS-U02] connecting from the catalog saves the server; a token one asks for it first', async () => {
    document.documentElement.lang = 'en';
    const calls = mainWith([]);
    const { container } = render(<McpsComponent host={GITHUB} id="claude-casa" />);
    const view = within(container);
    await view.findByText('No MCP server connected yet');
    const row = (name: string) => view.getByText(name).closest('section');
    fireEvent.click(
      within(row('Playwright') ?? container).getByRole('button', { name: 'Connect' }),
    );
    await waitFor(() => expect(view.getAllByText('Connected')).toHaveLength(2));
    fireEvent.click(within(row('GitHub') ?? container).getByRole('button', { name: 'Connect' }));
    fireEvent.change(view.getByLabelText('Personal access token'), { target: { value: 'ghp-1' } });
    const fields = view.getByLabelText('Personal access token').closest('div');
    expect(fields?.textContent).toBe('CancelConnect');
    fireEvent.click(within(fields ?? container).getByRole('button', { name: 'Connect' }));
    await waitFor(() =>
      expect(calls.filter((call) => call.channel === 'connections:configure')).toHaveLength(2),
    );
    expect(calls.at(-1)).toStrictEqual({
      channel: 'connections:configure',
      input: {
        id: 'claude-casa',
        servers: [
          PLAYWRIGHT,
          {
            name: 'github',
            transport: 'http',
            url: 'https://api.githubcopilot.com/mcp/',
            headers: { Authorization: 'Bearer ghp-1' },
          },
        ],
      },
    });
  });

  test('[STMCPC-BUS-U03] the connected servers in a card; Check asks the provider and shows the tools of each', async () => {
    document.documentElement.lang = 'en';
    const calls = mainWith([PLAYWRIGHT]);
    const { container } = render(<McpsComponent host={GITHUB} id="claude-casa" />);
    const view = within(container);
    expect((await view.findByText('npx @playwright/mcp@latest')).className).toBe(
      'min-w-0 truncate text-xs text-faint',
    );
    fireEvent.click(view.getByRole('button', { name: 'Check' }));
    await waitFor(() => expect(view.getByText('1 tool: click').tagName).toBe('P'));
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'connections:mcps',
      'connections:tools',
    ]);
  });
});
