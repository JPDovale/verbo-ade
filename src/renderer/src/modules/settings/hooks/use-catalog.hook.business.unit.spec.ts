import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { CodeHost } from '../../../../../shared/schemas/code-host.schema';
import { useCatalog } from './use-catalog.hook';

/** A hospedagem do código como o adapter do GitHub a declara, com o servidor MCP dela. */
const GITHUB: CodeHost = {
  id: 'github',
  label: 'GitHub',
  mcp: 'https://api.githubcopilot.com/mcp/',
};

/** Os ids da seção de desenvolvimento, com a hospedagem dada. */
function devIds(host: CodeHost | null): string[] | undefined {
  return renderHook(() => useCatalog(host)).result.current[0]?.presets.map((preset) => preset.id);
}

describe('useCatalog', () => {
  test('[STCATK-BUS-U01] the servers ready to connect, in sections and in order, described in the language of the interface', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useCatalog(GITHUB));
    expect(
      result.current.map((section) => [section.title, section.presets.map((preset) => preset.id)]),
    ).toStrictEqual([
      ['Desenvolvimento', ['context7', 'github', 'supabase', 'filesystem']],
      ['Navegador e testes', ['playwright', 'chrome-devtools']],
      ['Design', ['figma']],
      ['Trabalho e negócios', ['notion', 'stripe']],
      ['Raciocínio', ['memory', 'sequential-thinking']],
    ]);
    const github = result.current[0]?.presets[1];
    expect(github?.description).toBe('Repositórios, issues e pull requests.');
    expect(github?.fields).toStrictEqual([
      { key: 'token', label: 'Token de acesso pessoal', secret: true, optional: false },
    ]);
    document.documentElement.lang = 'en';
  });

  test('[STCATK-BUS-U03] the server of the code host enters only when its adapter declares one', () => {
    expect(devIds(null)).toStrictEqual(['context7', 'supabase', 'filesystem']);
    expect(devIds({ ...GITHUB, mcp: null })).toStrictEqual(['context7', 'supabase', 'filesystem']);
    expect(devIds(GITHUB)).toStrictEqual(['context7', 'github', 'supabase', 'filesystem']);
  });

  test('[STCATK-BUS-U02] each one builds its server from the fields: tokens in headers or variables, a folder as argument', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useCatalog(GITHUB));
    const [context7, github, , filesystem, playwright, , figma, notion] = result.current.flatMap(
      (section) => section.presets,
    );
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
