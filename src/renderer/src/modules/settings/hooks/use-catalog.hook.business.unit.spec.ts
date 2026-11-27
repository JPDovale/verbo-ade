import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useCatalog } from './use-catalog.hook';

describe('useCatalog', () => {
  test('[STCATK-BUS-U01] the servers ready to connect, in order, described in the language of the interface', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useCatalog());
    expect(result.current.map((preset) => preset.id)).toStrictEqual([
      'context7',
      'github',
      'playwright',
      'chrome-devtools',
      'figma',
      'notion',
      'supabase',
      'stripe',
      'filesystem',
      'memory',
      'sequential-thinking',
    ]);
    expect(result.current[1]?.description).toBe('Repositórios, issues e pull requests.');
    expect(result.current[1]?.fields).toStrictEqual([
      { key: 'token', label: 'Token de acesso pessoal', secret: true, optional: false },
    ]);
    document.documentElement.lang = 'en';
  });

  test('[STCATK-BUS-U02] each one builds its server from the fields: tokens in headers or variables, a folder as argument', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useCatalog());
    const [context7, github, playwright, , figma, notion, , , filesystem] = result.current;
    expect(context7?.build({})).toStrictEqual({
      name: 'context7',
      transport: 'http',
      url: 'https://mcp.context7.com/mcp',
      headers: {},
    });
    expect(context7?.build({ key: ' c7-1 ' })).toStrictEqual({
      name: 'context7',
      transport: 'http',
      url: 'https://mcp.context7.com/mcp',
      headers: { CONTEXT7_API_KEY: 'c7-1' },
    });
    expect(github?.build({ token: 'ghp-1' })).toStrictEqual({
      name: 'github',
      transport: 'http',
      url: 'https://api.githubcopilot.com/mcp/',
      headers: { Authorization: 'Bearer ghp-1' },
    });
    expect(playwright?.build({})).toStrictEqual({
      name: 'playwright',
      transport: 'stdio',
      command: 'npx',
      args: ['@playwright/mcp@latest'],
      env: {},
    });
    expect(figma?.build({})).toStrictEqual({
      name: 'figma',
      transport: 'http',
      url: 'http://127.0.0.1:3845/mcp',
      headers: {},
    });
    expect(notion?.build({ token: 'ntn-1' })).toStrictEqual({
      name: 'notion',
      transport: 'stdio',
      command: 'npx',
      args: ['-y', '@notionhq/notion-mcp-server'],
      env: { NOTION_TOKEN: 'ntn-1' },
    });
    expect(filesystem?.build({ folder: '/home/ana/projeto' })).toStrictEqual({
      name: 'filesystem',
      transport: 'stdio',
      command: 'npx',
      args: ['-y', '@modelcontextprotocol/server-filesystem', '/home/ana/projeto'],
      env: {},
    });
  });
});
