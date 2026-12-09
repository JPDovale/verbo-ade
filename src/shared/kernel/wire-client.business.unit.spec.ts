import { describe, expect, test } from 'vitest';
import { WireClient, type WireOptions } from './wire-client';

/** Uma conexão de mentira: os sinais que o cliente deu e os textos que ele mandou por ela. */
interface Line {
  readonly signals: Parameters<WireOptions['dial']>[0];
  readonly sent: string[];
}

/** A conexão que nunca foi aberta: os sinais dela não fazem nada, e nada foi mandado. */
const NO_LINE: Line = { signals: { opened() {}, received() {}, closed() {} }, sent: [] };

/** O cliente com conexões, relógio, eventos e voltas de mentira, tudo registrado. */
function rig(): {
  client: WireClient;
  /** A conexão de número `n`, na ordem em que o cliente as abriu. */
  line: (n: number) => Line;
  /** Quantas conexões o cliente abriu. */
  dialed: () => number;
  /** Roda a tarefa agendada de número `n` (uma nova tentativa de conexão). */
  run: (n: number) => void;
  delays: number[];
  events: unknown[];
  restored: string[];
} {
  const lines: Line[] = [];
  const delays: number[] = [];
  const tasks: (() => void)[] = [];
  const events: unknown[] = [];
  const restored: string[] = [];
  const client = new WireClient({
    dial: (signals) => {
      const sent: string[] = [];
      lines.push({ signals, sent });
      return { send: (text) => sent.push(text) };
    },
    later: (task, ms) => {
      tasks.push(task);
      delays.push(ms);
    },
    event: (channel, data) => events.push([channel, data]),
    restored: () => restored.push('restored'),
  });
  return {
    client,
    line: (n) => lines[n] ?? NO_LINE,
    dialed: () => lines.length,
    run: (n) => tasks[n]?.(),
    delays,
    events,
    restored,
  };
}

const reply = (id: number, result: unknown): string =>
  JSON.stringify({ type: 'reply', id, result });

const OFFLINE = {
  ok: false,
  error: {
    code: 'server-offline',
    message: 'O servidor de desenvolvimento do modo web não está respondendo.',
  },
};

describe('WireClient', () => {
  test('[WIRECL-BUS-U01] a call made before the connection opens goes out when it opens, and the reply resolves it', async () => {
    const { client, line } = rig();
    client.connect();
    const answer = client.invoke('notes:read', { id: 'n1' });
    expect(line(0).sent).toStrictEqual([]);
    line(0).signals.opened();
    expect(line(0).sent).toStrictEqual([
      '{"type":"call","id":0,"channel":"notes:read","input":{"id":"n1"}}',
    ]);
    line(0).signals.received(reply(0, { ok: true, value: 'texto' }));
    expect(await answer).toStrictEqual({ ok: true, value: 'texto' });
  });

  test('[WIRECL-BUS-U02] with the connection open, each call goes out at once with its own id', async () => {
    const { client, line } = rig();
    client.connect();
    line(0).signals.opened();
    const first = client.invoke('notes:read', { id: 'a' });
    const second = client.invoke('tags:list', {});
    expect(line(0).sent).toStrictEqual([
      '{"type":"call","id":0,"channel":"notes:read","input":{"id":"a"}}',
      '{"type":"call","id":1,"channel":"tags:list","input":{}}',
    ]);
    line(0).signals.received(reply(1, { ok: true, value: ['x'] }));
    line(0).signals.received(reply(0, { ok: false, error: { code: 'nope', message: 'Não.' } }));
    expect(await second).toStrictEqual({ ok: true, value: ['x'] });
    expect(await first).toStrictEqual({ ok: false, error: { code: 'nope', message: 'Não.' } });
  });

  test('[WIRECL-BUS-U03] an event goes to whoever listens; what is not a frame is ignored', () => {
    const { client, line, events } = rig();
    client.connect();
    line(0).signals.opened();
    line(0).signals.received('não é JSON');
    line(0).signals.received('"texto"');
    line(0).signals.received('{"type":"welcome"}');
    line(0).signals.received('{"type":"reply","id":"0","result":1}');
    line(0).signals.received(reply(9, { ok: true, value: 1 }));
    line(0).signals.received('{"type":"event","name":"notes:changed","data":{"id":"n1"}}');
    line(0).signals.received('{"type":"event","name":"notes:gone"}');
    line(0).signals.received('{"type":"event","name":3}');
    expect(events).toStrictEqual([
      ['notes:changed', { id: 'n1' }],
      ['notes:gone', undefined],
    ]);
  });

  test('[WIRECL-BUS-U04] a dropped connection fails what was waiting and tries again, each time later, up to 5 s', async () => {
    const { client, line, run, dialed, delays } = rig();
    client.connect();
    line(0).signals.opened();
    const sent = client.invoke('notes:read', { id: 'a' });
    line(0).signals.closed();
    expect(await sent).toStrictEqual(OFFLINE);
    run(0);
    const queued = client.invoke('tags:list', {});
    line(1).signals.closed();
    expect(await queued).toStrictEqual(OFFLINE);
    run(1);
    line(2).signals.closed();
    run(2);
    line(3).signals.closed();
    run(3);
    line(4).signals.closed();
    run(4);
    line(5).signals.closed();
    run(5);
    line(6).signals.closed();
    run(6);
    line(7).signals.closed();
    run(7);
    line(8).signals.closed();
    run(8);
    line(9).signals.closed();
    run(9);
    line(10).signals.closed();
    expect(delays).toStrictEqual([500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5000]);
    expect(dialed()).toBe(11);
  });

  test('[WIRECL-BUS-U05] a connection that comes back says so, and the next drop starts the delays over', () => {
    const { client, line, run, delays, restored } = rig();
    client.connect();
    line(0).signals.opened();
    expect(restored).toStrictEqual([]);
    line(0).signals.closed();
    run(0);
    line(1).signals.closed();
    run(1);
    line(2).signals.opened();
    expect(restored).toStrictEqual(['restored']);
    line(2).signals.closed();
    expect(delays).toStrictEqual([500, 1000, 500]);
  });
});
