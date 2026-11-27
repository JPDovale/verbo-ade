import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import { describeIssues } from '../../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import {
  mcpServerSchema,
  type McpInventory,
  type McpServer,
} from '../../../../../shared/schemas/mcp.schema';

type ServersState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly servers: readonly McpServer[] }
  | { readonly status: 'failed'; readonly message: string };

/** Como o provedor viu os servidores na última verificação. */
type Inventory =
  | { readonly status: 'idle' }
  | { readonly status: 'checking' }
  | { readonly status: 'ready'; readonly servers: readonly McpInventory[] }
  | { readonly status: 'failed'; readonly message: string };

/** Os campos de um servidor MCP como a pessoa os digitou, antes de virarem a configuração. */
export interface McpForm {
  readonly name: string;
  readonly transport: McpServer['transport'];
  /** A linha de comando inteira (o programa e os argumentos; aspas juntam um argumento com espaços). */
  readonly command: string;
  /** Uma variável por linha: `NOME=valor`. */
  readonly env: string;
  readonly url: string;
  /** Um cabeçalho por linha: `Nome: valor`. */
  readonly headers: string;
}

/** As palavras de uma linha de comando: separadas por espaço, com aspas juntando uma palavra. */
function words(line: string): string[] {
  return [...line.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(
    (match) => match[1] ?? match[2] ?? match[3] ?? '',
  );
}

/** Os pares de um texto, uma linha cada, pelo separador; a linha sem ele é o erro. */
function pairs(text: string, separator: string): Result<Record<string, string>, AppError> {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
  const broken = lines.find((line) => line.indexOf(separator) <= 0);
  if (broken !== undefined)
    return fail({ code: 'invalid-mcp', message: `Falta "${separator}" em: ${broken}` });
  return ok(
    Object.fromEntries(
      lines.map((line) => {
        const at = line.indexOf(separator);
        return [line.slice(0, at).trim(), line.slice(at + separator.length).trim()];
      }),
    ),
  );
}

/** O servidor descrito pelos campos, validado; ou o que está errado neles. */
function parsed(candidate: unknown): Result<McpServer, AppError> {
  const server = mcpServerSchema.safeParse(candidate);
  return server.success
    ? ok(server.data)
    : fail({ code: 'invalid-mcp', message: describeIssues(server.error) });
}

/**
 * O servidor MCP de um formulário: um processo local (a linha de comando e as variáveis) ou um
 * endereço HTTP (com os cabeçalhos). O que não fecha volta como erro, com a explicação.
 */
function mcpFromForm(form: McpForm): Result<McpServer, AppError> {
  const name = form.name.trim();
  if (form.transport === 'http') {
    const headers = pairs(form.headers, ':');
    if (!headers.ok) return headers;
    return parsed({ name, transport: 'http', url: form.url.trim(), headers: headers.value });
  }
  const env = pairs(form.env, '=');
  if (!env.ok) return env;
  const [command = '', ...args] = words(form.command);
  return parsed({ name, transport: 'stdio', command, args, env: env.value });
}

export interface Mcps {
  readonly state: ServersState;
  readonly inventory: Inventory;
  /** Acrescenta o servidor do formulário (ou troca o de mesmo nome): o erro, se não deu. */
  readonly add: (form: McpForm) => Promise<AppError | undefined>;
  /** Conecta um servidor pronto (do catálogo), trocando o de mesmo nome: o erro, se não deu. */
  readonly install: (server: McpServer) => Promise<AppError | undefined>;
  readonly remove: (name: string) => void;
  /** Pede ao provedor para subir os servidores e contar as ferramentas de cada um. */
  readonly check: () => void;
}

/** Os servidores MCP de uma conta: listar, acrescentar, remover e verificar no provedor. */
export function useMcps(id: string): Mcps {
  const [state, setState] = useState<ServersState>({ status: 'loading' });
  const [inventory, setInventory] = useState<Inventory>({ status: 'idle' });
  useEffect(() => {
    void window.verbo.connections
      .mcps({ id })
      .then((result) =>
        setState(
          result.ok
            ? { status: 'ready', servers: result.value.servers }
            : { status: 'failed', message: result.error.message },
        ),
      );
  }, [id]);
  const servers = state.status === 'ready' ? state.servers : [];
  const save = useCallback(
    async (next: readonly McpServer[]): Promise<AppError | undefined> => {
      const saved = await window.verbo.connections.configure({ id, servers: [...next] });
      if (!saved.ok) return saved.error;
      setState({ status: 'ready', servers: saved.value.servers });
      setInventory({ status: 'idle' });
      return undefined;
    },
    [id],
  );
  return {
    state,
    inventory,
    add: (form) => {
      const server = mcpFromForm(form);
      if (!server.ok) return Promise.resolve(server.error);
      const others = servers.filter((item) => item.name !== server.value.name);
      return save([...others, server.value]);
    },
    install: (server) => save([...servers.filter((item) => item.name !== server.name), server]),
    remove: (name) => void save(servers.filter((item) => item.name !== name)),
    check: () => {
      setInventory({ status: 'checking' });
      void window.verbo.connections
        .tools({ id })
        .then((result) =>
          setInventory(
            result.ok
              ? { status: 'ready', servers: result.value.servers }
              : { status: 'failed', message: result.error.message },
          ),
        );
    },
  };
}
