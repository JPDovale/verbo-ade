import { z } from 'zod';
import type { RunningCommand } from './command';

/** Uma mensagem JSON-RPC (uma por linha): resposta, notificação ou pedido do outro lado. */
const incomingSchema = z.object({
  id: z.union([z.number(), z.string()]).optional(),
  method: z.string().optional(),
  params: z.unknown().optional(),
  result: z.unknown().optional(),
  error: z.object({ message: z.string() }).optional(),
});

export type JsonRpcMessage = z.infer<typeof incomingSchema>;
/** A resposta a um pedido: o resultado, ou o erro (também quando o programa termina antes). */
export type JsonRpcReply = Pick<JsonRpcMessage, 'result' | 'error'>;
export type JsonRpcId = number | string;

/** A mensagem numa linha da saída (o que não é JSON-RPC, como um log, fica de fora). */
function messageIn(line: string): JsonRpcMessage | undefined {
  try {
    const parsed = incomingSchema.safeParse(JSON.parse(line));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Uma conversa JSON-RPC com um programa rodando, uma mensagem por linha: pedidos que esperam a
 * resposta, avisos, e as respostas aos pedidos do programa (que chegam, com as notificações, por
 * `onMessage`).
 */
export class JsonRpc {
  private last = 0;
  private pending = '';
  private readonly waiting = new Map<JsonRpcId, (reply: JsonRpcReply) => void>();

  constructor(
    private readonly program: RunningCommand,
    private readonly onMessage: (message: JsonRpcMessage) => void,
    /** Roda `run` daqui a `ms` milissegundos (o timer fica com quem cria a conversa). */
    private readonly later: (ms: number, run: () => void) => void,
  ) {
    program.onOutput((text) => this.feed(text));
    void program.exit.then(() => {
      const gone = { error: { message: 'o programa terminou' } };
      this.waiting.forEach((resolve) => resolve(gone));
      this.waiting.clear();
    });
  }

  /** Um pedido: espera a resposta dele (com `timeout`, em milissegundos, desiste com um erro). */
  request(method: string, params: unknown, timeout?: number): Promise<JsonRpcReply> {
    this.last += 1;
    const id = this.last;
    const reply = new Promise<JsonRpcReply>((resolve) => {
      this.waiting.set(id, resolve);
      if (timeout !== undefined)
        this.later(timeout, () => resolve({ error: { message: 'sem resposta a tempo' } }));
    });
    this.send({ method, id, params });
    return reply;
  }

  /** O aperto de mão do protocolo: o `initialize` (com quem somos) e, aceito, o `initialized`. */
  async handshake(params: unknown, timeout?: number): Promise<JsonRpcReply> {
    const hello = await this.request('initialize', params, timeout);
    if (!hello.error) this.notify('initialized');
    return hello;
  }

  /** Um aviso, sem resposta. */
  notify(method: string): void {
    this.send({ method });
  }

  /** Responde a um pedido do programa. */
  answer(id: JsonRpcId, result: unknown): void {
    this.send({ id, result });
  }

  /** Recusa um pedido do programa (método que não atendemos). */
  refuse(id: JsonRpcId, message: string): void {
    this.send({ id, error: { code: -32601, message } });
  }

  private send(message: object): void {
    this.program.write(`${JSON.stringify(message)}\n`);
  }

  private feed(text: string): void {
    const lines = `${this.pending}${text}`.split('\n');
    this.pending = lines.pop() ?? '';
    lines.map(messageIn).forEach((message) => message && this.deliver(message));
  }

  /** Uma resposta vai para quem pediu; o resto (notificações e pedidos) para `onMessage`. */
  private deliver(message: JsonRpcMessage): void {
    const id = message.id ?? '';
    const resolve = message.method === undefined ? this.waiting.get(id) : undefined;
    if (!resolve) return this.onMessage(message);
    this.waiting.delete(id);
    resolve(message);
  }
}
