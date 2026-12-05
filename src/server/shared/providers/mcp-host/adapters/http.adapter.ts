import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { z } from 'zod';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { AppTool, ToolAnswer } from '../../../../../shared/schemas/chat.schema';
import { McpHostProvider, type Exposed } from '../mcp-host.provider';

/** A versão do protocolo MCP que o servidor diz falar (o cliente pede a dele; esta é a de referência). */
const PROTOCOL = '2025-06-18';

/** Um pedido JSON-RPC (sem `id`, uma notificação). */
const requestSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number()]).optional(),
  method: z.string(),
  params: z.unknown().optional(),
});

/** A chamada de uma ferramenta (`tools/call`). */
const callSchema = z.object({ name: z.string(), arguments: z.unknown().optional() });

/** A entrada de uma ferramenta em JSON Schema, sem o dialeto. */
function schemaOf(tool: AppTool): Record<string, unknown> {
  const { $schema: _dialect, ...schema } = z.toJSONSchema(tool.input);
  return schema;
}

/** A resposta de uma ferramenta no formato do MCP: o texto e, se veio, a imagem. */
function contentOf(said: ToolAnswer): unknown[] {
  if (typeof said === 'string') return [{ type: 'text', text: said }];
  return [
    { type: 'text', text: said.text },
    { type: 'image', data: said.image.data, mimeType: said.image.mediaType },
  ];
}

/** O corpo inteiro de um pedido HTTP. */
function bodyOf(request: IncomingMessage): Promise<string> {
  return new Promise((done) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => done(Buffer.concat(chunks).toString('utf8')));
    request.on('error', () => done(''));
  });
}

/** O JSON do corpo (`null` quando não é JSON). */
function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** Responde em JSON. */
function reply(response: ServerResponse, status: number, body?: unknown): void {
  response.writeHead(status, body === undefined ? {} : { 'content-type': 'application/json' });
  response.end(body === undefined ? undefined : JSON.stringify(body));
}

/** O resultado de um método MCP, ou o erro JSON-RPC. */
async function answer(
  tools: readonly AppTool[],
  method: string,
  params: unknown,
): Promise<{ result: unknown } | { error: { code: number; message: string } }> {
  if (method === 'initialize')
    return {
      result: {
        protocolVersion: PROTOCOL,
        capabilities: { tools: {} },
        serverInfo: { name: 'verbo', version: '1' },
      },
    };
  if (method === 'ping') return { result: {} };
  if (method === 'tools/list')
    return {
      result: {
        tools: tools
          .filter((tool) => tool.hidden !== true)
          .map((tool) => ({
            name: tool.name,
            description: tool.description,
            inputSchema: schemaOf(tool),
          })),
      },
    };
  if (method !== 'tools/call')
    return { error: { code: -32601, message: `Sem o método ${method}.` } };
  const call = callSchema.safeParse(params);
  const tool = call.success ? tools.find((item) => item.name === call.data.name) : undefined;
  if (!call.success || tool === undefined)
    return { error: { code: -32602, message: 'O Verbo ADE não tem essa ferramenta.' } };
  const input = tool.input.safeParse(call.data.arguments ?? {});
  if (!input.success)
    return {
      result: {
        content: [{ type: 'text', text: `A entrada não serve para ${tool.name}.` }],
        isError: true,
      },
    };
  return { result: { content: contentOf(await tool.start(input.data)), isError: false } };
}

/**
 * O servidor MCP do Verbo pelo `node:http`, só no `127.0.0.1`, numa porta que o sistema dá: sobe na
 * primeira exposição e fica. Cada turno ganha um caminho secreto (`/mcp/<token>`), e só ele chama as
 * ferramentas do turno; o caminho some com o turno. As respostas são JSON simples (o "Streamable
 * HTTP" sem stream), e uma ferramenta longa (os testes) segura a resposta até acabar.
 */
export class HttpAdapter extends McpHostProvider {
  private readonly turns = new Map<string, readonly AppTool[]>();
  private server: Promise<Server> | undefined;

  override async expose(tools: readonly AppTool[]): Promise<Result<Exposed, AppError>> {
    try {
      const server = await this.started();
      const { port } = server.address() as AddressInfo;
      const token = randomBytes(24).toString('hex');
      this.turns.set(token, tools);
      return ok({
        url: `http://127.0.0.1:${String(port)}/mcp/${token}`,
        close: () => this.turns.delete(token),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail({
        code: 'mcp-host-failed',
        message: `O servidor MCP do Verbo não subiu: ${message}`,
      });
    }
  }

  /** O servidor, subindo na primeira vez. */
  private started(): Promise<Server> {
    this.server ??= new Promise((done, reject) => {
      const server = createServer((request, response) => {
        // Um pedido que falha no meio ainda recebe resposta (e não derruba o servidor).
        void this.handle(request, response).catch(() => reply(response, 500));
      });
      server.once('error', reject);
      // Uma chamada de testes pode levar horas: nada de tempo limite na conexão.
      server.requestTimeout = 0;
      server.headersTimeout = 0;
      server.listen(0, '127.0.0.1', () => done(server));
    });
    return this.server;
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const token = /^\/mcp\/([0-9a-f]+)$/.exec(request.url ?? '')?.[1];
    const tools = token === undefined ? undefined : this.turns.get(token);
    if (tools === undefined) return reply(response, 404, { error: 'not found' });
    if (request.method === 'DELETE') return reply(response, 200);
    if (request.method !== 'POST') return reply(response, 405);
    const parsed = requestSchema.safeParse(jsonOf(await bodyOf(request)));
    if (!parsed.success)
      return reply(response, 400, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'JSON-RPC inválido.' },
      });
    const { id, method, params } = parsed.data;
    if (id === undefined) return reply(response, 202);
    const answered = await answer(tools, method, params);
    return reply(response, 200, { jsonrpc: '2.0', id, ...answered });
  }
}
