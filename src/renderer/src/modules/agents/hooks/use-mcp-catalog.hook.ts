import { useEffect, useState } from 'react';
import type { Provider } from '../../../../../shared/schemas/connection.schema';
import type { McpInventory, McpServer } from '../../../../../shared/schemas/mcp.schema';

/** Um servidor MCP oferecido ao agente: a configuração e a conta (do provedor) em que ele está. */
export interface Offered {
  readonly server: McpServer;
  readonly account: string;
}

/** As ferramentas de um servidor: ainda perguntando ao provedor, as que ele listou, ou o erro. */
export type Tools =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly tools: McpInventory['tools'] }
  | { readonly status: 'failed'; readonly message: string };

export interface McpCatalog {
  /** Os servidores das contas do provedor, sem nomes repetidos (vale o da primeira conta). */
  readonly servers: readonly Offered[];
  /** As ferramentas de cada servidor já perguntado, pelo nome dele. */
  readonly tools: Readonly<Record<string, Tools>>;
  /** Pergunta ao provedor as ferramentas do servidor (uma vez). */
  readonly inspect: (name: string) => void;
}

/** Os servidores de todas as contas do provedor, sem repetir nome. */
async function serversOf(provider: Provider): Promise<Offered[]> {
  const listed = await window.imago.connections.list({});
  if (!listed.ok) return [];
  const accounts = listed.value.connections.filter((item) => item.provider === provider);
  const each = await Promise.all(
    accounts.map(async (account) => {
      const read = await window.imago.connections.mcps({ id: account.id });
      return read.ok ? read.value.servers.map((server) => ({ server, account: account.id })) : [];
    }),
  );
  return each
    .flat()
    .filter(
      (item, index, all) =>
        all.findIndex((other) => other.server.name === item.server.name) === index,
    );
}

/** As ferramentas do servidor pelo que o provedor viu: as listadas, ou por que ele não subiu. */
function toolsOf(seen: readonly McpInventory[], name: string): Tools {
  const server = seen.find((item) => item.server === name);
  if (server?.status === 'connected') return { status: 'ready', tools: server.tools };
  return { status: 'failed', message: server?.detail ?? '' };
}

/**
 * Os servidores MCP que um agente do provedor pode receber (os das contas dele, nas conexões) e,
 * pedidas, as ferramentas de cada um, perguntadas ao provedor na conta do servidor.
 */
export function useMcpCatalog(provider: Provider): McpCatalog {
  const [catalog, setCatalog] = useState<{ provider: Provider; servers: readonly Offered[] }>();
  const [tools, setTools] = useState<Readonly<Record<string, Tools>>>({});
  useEffect(() => {
    void serversOf(provider).then((servers) => setCatalog({ provider, servers }));
  }, [provider]);
  const servers = catalog?.provider === provider ? catalog.servers : [];
  return {
    servers,
    tools,
    inspect: (name) => {
      const offered = servers.find((item) => item.server.name === name);
      if (!offered || tools[name]) return;
      setTools((current) => ({ ...current, [name]: { status: 'loading' } }));
      void window.imago.connections.tools({ id: offered.account }).then((result) => {
        const found = result.ok
          ? toolsOf(result.value.servers, name)
          : ({ status: 'failed', message: result.error.message } as const);
        setTools((current) => ({ ...current, [name]: found }));
      });
    },
  };
}
