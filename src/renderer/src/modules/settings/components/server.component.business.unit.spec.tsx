import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ServerComponent } from './server.component';

const GITHUB = {
  name: 'github',
  transport: 'stdio' as const,
  command: 'npx',
  args: ['-y', 'server-github'],
  env: {},
};
const LINEAR = {
  name: 'linear',
  transport: 'http' as const,
  url: 'https://mcp.linear.app/mcp',
  headers: {},
};

describe('ServerComponent', () => {
  test('[STSRVC-BUS-U01] before any check: the initial, the name, what it runs and remove', () => {
    document.documentElement.lang = 'en';
    const removed: string[] = [];
    const { container } = render(
      <ServerComponent onRemove={(name) => removed.push(name)} seen={undefined} server={GITHUB} />,
    );
    expect(container.textContent).toBe('githubnpx -y server-github');
    expect(container.querySelector('span > svg')?.getAttribute('viewBox')).toBe('0 0 24 24');
    fireEvent.click(within(container).getByLabelText('Remove'));
    expect(removed).toStrictEqual(['github']);
  });

  test('[STSRVC-BUS-U02] checked and connected: the green dot by the name, and how many tools with their names', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <ServerComponent
        onRemove={() => {}}
        seen={{
          server: 'linear',
          status: 'connected',
          tools: [{ name: 'list_issues' }, { name: 'create_issue', description: 'Abre' }],
        }}
        server={LINEAR}
      />,
    );
    expect(container.textContent).toBe(
      'LlinearConnectedhttps://mcp.linear.app/mcp2 tools: list_issues, create_issue',
    );
    expect(container.querySelector('svg[aria-label="Connected"]')?.getAttribute('class')).toBe(
      'size-2 shrink-0 fill-current text-positive',
    );
  });

  test('[STSRVC-BUS-U03] checked and failed: the red dot with the reason, and the reason below', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <ServerComponent
        onRemove={() => {}}
        seen={{ server: 'github', status: 'failed', detail: 'sem token', tools: [] }}
        server={GITHUB}
      />,
    );
    expect(container.textContent).toBe('githubsem tokennpx -y server-githubsem token');
    expect(container.querySelector('svg[aria-label="sem token"]')?.getAttribute('class')).toBe(
      'size-2 shrink-0 fill-current text-danger',
    );
    expect(container.querySelector('p.text-danger')?.textContent).toBe('sem token');
  });
});
