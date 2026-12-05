import { assert, describe, expect, test } from 'vitest';
import { z } from 'zod';
import type { AppTool } from '../../../../../shared/schemas/chat.schema';
import { HttpAdapter } from './http.adapter';

/** O que o servidor respondeu: o status, o tipo do corpo e o corpo em texto. */
interface Answered {
  readonly status: number;
  readonly type: string | null;
  readonly text: string;
}

/** Manda `body` (já em texto) ao endereço, pelo método dado. */
async function send(url: string, body?: string, method = 'POST'): Promise<Answered> {
  const response = await fetch(url, {
    method,
    headers: { 'content-type': 'application/json' },
    ...(body !== undefined && { body }),
  });
  return {
    status: response.status,
    type: response.headers.get('content-type'),
    text: await response.text(),
  };
}

/** Um pedido JSON-RPC ao servidor MCP: o corpo da resposta, já lido do JSON. */
async function rpc(
  url: string,
  id: number | string,
  method: string,
  params?: unknown,
): Promise<unknown> {
  const answered = await send(url, JSON.stringify({ jsonrpc: '2.0', id, method, params }));
  const body: unknown = JSON.parse(answered.text);
  return body;
}

/** As ferramentas de um turno: `run_tests` anota cada entrada e responde com as baterias. */
function testing() {
  const started: Record<string, unknown>[] = [];
  const tools: AppTool[] = [
    {
      name: 'run_tests',
      description: 'Roda os testes.',
      input: z.object({ suites: z.array(z.string()).optional(), wait: z.boolean() }),
      start: (input) => {
        started.push(input);
        return Promise.resolve(`Na fila: ${JSON.stringify(input)}`);
      },
    },
  ];
  return { tools, started };
}

/** Expõe as ferramentas num servidor novo: o endereço do turno e como fechá-lo. */
async function exposed(tools: readonly AppTool[], host = new HttpAdapter()) {
  const result = await host.expose(tools);
  assert(result.ok);
  return { ...result.value, host };
}

describe('HttpAdapter', () => {
  test('[HTTP-BUS-U01] answers initialize with the protocol, the tools capability and who it is, and ping with nothing', async () => {
    const { url } = await exposed(testing().tools);
    const where = new URL(url);
    expect([where.protocol, where.hostname]).toStrictEqual(['http:', '127.0.0.1']);
    expect(where.pathname.split('/').slice(0, 2)).toStrictEqual(['', 'mcp']);
    expect(where.pathname.length).toBe('/mcp/'.length + 48);
    const answered = await send(
      url,
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' }),
    );
    expect([answered.status, answered.type]).toStrictEqual([200, 'application/json']);
    expect(JSON.parse(answered.text)).toStrictEqual({
      jsonrpc: '2.0',
      id: 1,
      result: {
        protocolVersion: '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'verbo', version: '1' },
      },
    });
    expect(await rpc(url, 3, 'ping')).toStrictEqual({ jsonrpc: '2.0', id: 3, result: {} });
  });

  test('[HTTP-BUS-U02] a notification is accepted with 202 and no body', async () => {
    const { url } = await exposed(testing().tools);
    expect(
      await send(url, JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })),
    ).toStrictEqual({ status: 202, type: null, text: '' });
  });

  test('[HTTP-BUS-U03] tools/list has the tools of the turn, with their input in JSON Schema', async () => {
    const { url } = await exposed(testing().tools);
    expect(await rpc(url, 2, 'tools/list')).toStrictEqual({
      jsonrpc: '2.0',
      id: 2,
      result: {
        tools: [
          {
            name: 'run_tests',
            description: 'Roda os testes.',
            inputSchema: {
              type: 'object',
              properties: {
                suites: { type: 'array', items: { type: 'string' } },
                wait: { type: 'boolean' },
              },
              required: ['wait'],
              additionalProperties: false,
            },
          },
        ],
      },
    });
  });

  test('[HTTP-BUS-U04] tools/call runs the tool with the checked input and answers its text', async () => {
    const { tools, started } = testing();
    const { url } = await exposed(tools);
    const input = { suites: ['unit'], wait: false };
    expect(
      await rpc(url, 'abc', 'tools/call', { name: 'run_tests', arguments: input }),
    ).toStrictEqual({
      jsonrpc: '2.0',
      id: 'abc',
      result: {
        content: [{ type: 'text', text: 'Na fila: {"suites":["unit"],"wait":false}' }],
        isError: false,
      },
    });
    expect(started).toStrictEqual([input]);
  });

  test('[HTTP-BUS-U05] an input the tool does not take is an error result, and the tool does not run', async () => {
    const { tools, started } = testing();
    const { url } = await exposed(tools);
    const bad = {
      content: [{ type: 'text', text: 'A entrada não serve para run_tests.' }],
      isError: true,
    };
    expect(
      await rpc(url, 4, 'tools/call', { name: 'run_tests', arguments: { suites: 'unit' } }),
    ).toStrictEqual({ jsonrpc: '2.0', id: 4, result: bad });
    expect(await rpc(url, 5, 'tools/call', { name: 'run_tests' })).toStrictEqual({
      jsonrpc: '2.0',
      id: 5,
      result: bad,
    });
    expect(started).toStrictEqual([]);
  });

  test('[HTTP-BUS-U06] a tool the turn does not have, or a call without a name, is invalid params', async () => {
    const { url } = await exposed(testing().tools);
    const unknown = { code: -32602, message: 'O Verbo ADE não tem essa ferramenta.' };
    expect(await rpc(url, 6, 'tools/call', { name: 'delegate', arguments: {} })).toStrictEqual({
      jsonrpc: '2.0',
      id: 6,
      error: unknown,
    });
    expect(await rpc(url, 7, 'tools/call', { arguments: {} })).toStrictEqual({
      jsonrpc: '2.0',
      id: 7,
      error: unknown,
    });
  });

  test('[HTTP-BUS-U07] a method the server does not have is method not found', async () => {
    const { url } = await exposed(testing().tools);
    expect(await rpc(url, 8, 'resources/list')).toStrictEqual({
      jsonrpc: '2.0',
      id: 8,
      error: { code: -32601, message: 'Sem o método resources/list.' },
    });
  });

  test('[HTTP-BUS-U08] a body that is not JSON, or not JSON-RPC, is a 400 parse error', async () => {
    const { url } = await exposed(testing().tools);
    const refused = {
      status: 400,
      type: 'application/json',
      text: JSON.stringify({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'JSON-RPC inválido.' },
      }),
    };
    expect(await send(url, '{nada')).toStrictEqual(refused);
    expect(await send(url, JSON.stringify({ id: 1, method: 'ping' }))).toStrictEqual(refused);
    expect(await send(url, '')).toStrictEqual(refused);
  });

  test('[HTTP-BUS-U09] a wrong token or another path is not found, and only POST (or DELETE) is allowed', async () => {
    const { url } = await exposed(testing().tools);
    const where = new URL(url);
    const missing = { status: 404, type: 'application/json', text: '{"error":"not found"}' };
    expect(await send(`${where.origin}/mcp/${'0'.repeat(48)}`, '{}')).toStrictEqual(missing);
    expect(await send(`${where.origin}/mcp/segredo`, '{}')).toStrictEqual(missing);
    expect(await send(`${where.origin}/`, '{}')).toStrictEqual(missing);
    expect(await send(url, undefined, 'GET')).toStrictEqual({ status: 405, type: null, text: '' });
    expect(await send(url, undefined, 'DELETE')).toStrictEqual({
      status: 200,
      type: null,
      text: '',
    });
  });

  test('[HTTP-BUS-U10] closing an exposure removes its path, and the others stay', async () => {
    const host = new HttpAdapter();
    const first = await exposed(testing().tools, host);
    const second = await exposed(testing().tools, host);
    first.close();
    expect(
      await send(first.url, JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' })),
    ).toStrictEqual({
      status: 404,
      type: 'application/json',
      text: '{"error":"not found"}',
    });
    expect(await rpc(second.url, 1, 'ping')).toStrictEqual({ jsonrpc: '2.0', id: 1, result: {} });
    second.close();
    expect((await send(second.url, '{}')).status).toBe(404);
  });

  test('[HTTP-BUS-U11] two exposures get different paths on the same server, each with only its tools', async () => {
    const host = new HttpAdapter();
    const tests = testing();
    const delegate: AppTool = {
      name: 'delegate',
      description: 'Passa tarefas.',
      input: z.object({ agent: z.string() }),
      start: (input) => Promise.resolve(`Passada a ${JSON.stringify(input)}`),
    };
    const first = await exposed(tests.tools, host);
    const second = await exposed([delegate], host);
    expect(first.url).not.toBe(second.url);
    expect(new URL(first.url).origin).toBe(new URL(second.url).origin);
    expect(
      await rpc(second.url, 1, 'tools/call', { name: 'delegate', arguments: { agent: 'ana' } }),
    ).toStrictEqual({
      jsonrpc: '2.0',
      id: 1,
      result: { content: [{ type: 'text', text: 'Passada a {"agent":"ana"}' }], isError: false },
    });
    expect(
      await rpc(first.url, 2, 'tools/call', { name: 'delegate', arguments: { agent: 'ana' } }),
    ).toStrictEqual({
      jsonrpc: '2.0',
      id: 2,
      error: { code: -32602, message: 'O Verbo ADE não tem essa ferramenta.' },
    });
    expect(tests.started).toStrictEqual([]);
  });

  test('[HTTP-BUS-U12] a tool that answers text and an image (a screenshot) comes back with both blocks', async () => {
    const image = { mediaType: 'image/jpeg' as const, data: '/9j/AA==' };
    const tools: AppTool[] = [
      {
        name: 'browser_screenshot',
        description: 'Captura a página.',
        input: z.object({}),
        start: () => Promise.resolve({ text: 'Captura da aba b1', image }),
      },
    ];
    const { url } = await exposed(tools);
    expect(
      await rpc(url, 7, 'tools/call', { name: 'browser_screenshot', arguments: {} }),
    ).toStrictEqual({
      jsonrpc: '2.0',
      id: 7,
      result: {
        content: [
          { type: 'text', text: 'Captura da aba b1' },
          { type: 'image', data: '/9j/AA==', mimeType: 'image/jpeg' },
        ],
        isError: false,
      },
    });
  });

  test('[HTTP-BUS-U13] a hidden tool is out of tools/list, but whoever knows its name can call it', async () => {
    const calls: Record<string, unknown>[] = [];
    const hidden: AppTool = {
      name: 'command_after',
      description: 'Tira o comando da fila.',
      input: z.strictObject({ id: z.string() }),
      hidden: true,
      start: (input) => {
        calls.push(input);
        return Promise.resolve('{}');
      },
    };
    const { url } = await exposed([...testing().tools, hidden]);
    expect(await rpc(url, 1, 'tools/list')).toStrictEqual({
      jsonrpc: '2.0',
      id: 1,
      result: {
        tools: [
          {
            name: 'run_tests',
            description: 'Roda os testes.',
            inputSchema: {
              type: 'object',
              properties: {
                suites: { type: 'array', items: { type: 'string' } },
                wait: { type: 'boolean' },
              },
              required: ['wait'],
              additionalProperties: false,
            },
          },
        ],
      },
    });
    expect(
      await rpc(url, 2, 'tools/call', { name: 'command_after', arguments: { id: 'call_1' } }),
    ).toStrictEqual({
      jsonrpc: '2.0',
      id: 2,
      result: { content: [{ type: 'text', text: '{}' }], isError: false },
    });
    expect(calls).toStrictEqual([{ id: 'call_1' }]);
  });
});
