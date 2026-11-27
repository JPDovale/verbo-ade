import type { McpServer } from '../../../../../shared/schemas/mcp.schema';
import { useText } from '../../language/hooks/use-text.hook';

/** Um texto nos dois idiomas da interface. */
interface Phrase {
  readonly en: string;
  readonly pt: string;
}

/** Um campo que o servidor pede ao conectar: um token, uma pasta. */
interface FieldSpec {
  readonly key: string;
  readonly label: Phrase;
  /** Um segredo (um token): o texto não aparece. */
  readonly secret: boolean;
  /** Dá para conectar sem ele. */
  readonly optional: boolean;
}

interface PresetSpec {
  readonly id: string;
  readonly name: string;
  readonly description: Phrase;
  readonly fields: readonly FieldSpec[];
  readonly build: (values: Readonly<Record<string, string>>) => McpServer;
}

/** Um servidor MCP pronto para conectar: o nome, o que ele faz, os campos que pede e a configuração. */
export interface Preset {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly fields: readonly {
    readonly key: string;
    readonly label: string;
    readonly secret: boolean;
    readonly optional: boolean;
  }[];
  /** A configuração do servidor com os campos preenchidos. */
  readonly build: (values: Readonly<Record<string, string>>) => McpServer;
}

/** Um servidor local rodado pelo `npx`. */
function npx(name: string, args: readonly string[], env: Record<string, string> = {}): McpServer {
  return { name, transport: 'stdio', command: 'npx', args: [...args], env };
}

/** Um servidor por HTTP, com os cabeçalhos dados (os vazios ficam de fora). */
function http(name: string, url: string, headers: Record<string, string> = {}): McpServer {
  const filled = Object.entries(headers).filter(([, value]) => value.trim() !== '');
  return { name, transport: 'http', url, headers: Object.fromEntries(filled) };
}

/** O valor de um campo, sem espaços nas pontas (vazio quando não veio). */
function valueOf(values: Readonly<Record<string, string>>, key: string): string {
  return values[key]?.trim() ?? '';
}

/** O cabeçalho de autorização com o token (nenhum, sem token). */
function bearer(token: string): Record<string, string> {
  return token === '' ? {} : { Authorization: `Bearer ${token}` };
}

const TOKEN = { key: 'token', secret: true, optional: false } as const;

/** Os servidores do catálogo, na ordem em que aparecem. */
const PRESETS: readonly PresetSpec[] = [
  {
    id: 'context7',
    name: 'Context7',
    description: {
      en: 'Up-to-date documentation of libraries and frameworks.',
      pt: 'Documentação atualizada de bibliotecas e frameworks.',
    },
    fields: [
      {
        key: 'key',
        label: { en: 'API key (optional)', pt: 'Chave da API (opcional)' },
        secret: true,
        optional: true,
      },
    ],
    build: (values) =>
      http('context7', 'https://mcp.context7.com/mcp', {
        CONTEXT7_API_KEY: valueOf(values, 'key'),
      }),
  },
  {
    id: 'github',
    name: 'GitHub',
    description: {
      en: 'Repositories, issues and pull requests.',
      pt: 'Repositórios, issues e pull requests.',
    },
    fields: [{ ...TOKEN, label: { en: 'Personal access token', pt: 'Token de acesso pessoal' } }],
    build: (values) =>
      http('github', 'https://api.githubcopilot.com/mcp/', bearer(valueOf(values, 'token'))),
  },
  {
    id: 'playwright',
    name: 'Playwright',
    description: {
      en: 'Drives a browser: opens pages, clicks, fills in and takes screenshots.',
      pt: 'Controla um navegador: abre páginas, clica, preenche e tira prints.',
    },
    fields: [],
    build: () => npx('playwright', ['@playwright/mcp@latest']),
  },
  {
    id: 'chrome-devtools',
    name: 'Chrome DevTools',
    description: {
      en: 'Inspects Chrome: console, network and performance.',
      pt: 'Inspeciona o Chrome: console, rede e desempenho.',
    },
    fields: [],
    build: () => npx('chrome-devtools', ['-y', 'chrome-devtools-mcp@latest']),
  },
  {
    id: 'figma',
    name: 'Figma',
    description: {
      en: 'The designs open in the Figma app (Dev Mode server).',
      pt: 'Os designs abertos no app do Figma (servidor do Dev Mode).',
    },
    fields: [],
    build: () => http('figma', 'http://127.0.0.1:3845/mcp'),
  },
  {
    id: 'notion',
    name: 'Notion',
    description: {
      en: 'Pages and databases of a workspace.',
      pt: 'Páginas e bancos de um workspace.',
    },
    fields: [{ ...TOKEN, label: { en: 'Integration token', pt: 'Token da integração' } }],
    build: (values) =>
      npx('notion', ['-y', '@notionhq/notion-mcp-server'], {
        NOTION_TOKEN: valueOf(values, 'token'),
      }),
  },
  {
    id: 'supabase',
    name: 'Supabase',
    description: {
      en: 'Projects, tables, queries and migrations.',
      pt: 'Projetos, tabelas, consultas e migrações.',
    },
    fields: [{ ...TOKEN, label: { en: 'Access token', pt: 'Token de acesso' } }],
    build: (values) =>
      npx('supabase', ['-y', '@supabase/mcp-server-supabase@latest'], {
        SUPABASE_ACCESS_TOKEN: valueOf(values, 'token'),
      }),
  },
  {
    id: 'stripe',
    name: 'Stripe',
    description: {
      en: 'Customers, payments and products.',
      pt: 'Clientes, pagamentos e produtos.',
    },
    fields: [{ ...TOKEN, label: { en: 'Secret key', pt: 'Chave secreta' } }],
    build: (values) => http('stripe', 'https://mcp.stripe.com', bearer(valueOf(values, 'token'))),
  },
  {
    id: 'filesystem',
    name: 'Filesystem',
    description: {
      en: 'Reads and writes the files of a folder.',
      pt: 'Lê e escreve os arquivos de uma pasta.',
    },
    fields: [
      { key: 'folder', label: { en: 'Folder', pt: 'Pasta' }, secret: false, optional: false },
    ],
    build: (values) =>
      npx('filesystem', [
        '-y',
        '@modelcontextprotocol/server-filesystem',
        valueOf(values, 'folder'),
      ]),
  },
  {
    id: 'memory',
    name: 'Memory',
    description: {
      en: 'A memory of facts that lasts between conversations.',
      pt: 'Uma memória de fatos que dura entre as conversas.',
    },
    fields: [],
    build: () => npx('memory', ['-y', '@modelcontextprotocol/server-memory']),
  },
  {
    id: 'sequential-thinking',
    name: 'Sequential Thinking',
    description: {
      en: 'Thinks a problem through step by step.',
      pt: 'Pensa um problema passo a passo.',
    },
    fields: [],
    build: () =>
      npx('sequential-thinking', ['-y', '@modelcontextprotocol/server-sequential-thinking']),
  },
];

/**
 * O catálogo de servidores MCP prontos para conectar (como os dos próprios Claude Code e Codex), no
 * idioma da interface: cada um com o que faz, os campos que pede (um token, uma pasta) e a
 * configuração que nasce deles.
 */
export function useCatalog(): readonly Preset[] {
  const { locale } = useText();
  return PRESETS.map((preset) => ({
    ...preset,
    description: preset.description[locale],
    fields: preset.fields.map((field) => ({ ...field, label: field.label[locale] })),
  }));
}
