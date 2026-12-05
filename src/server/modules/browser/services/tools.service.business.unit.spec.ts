import { describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { browserEvents } from '../../../../shared/contracts/browser.contract';
import { CAPABILITIES } from '../../../../shared/schemas/wire.schema';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { RelayRepository } from '../repositories/relay.repository';
import { DriveService } from './drive.service';
import { ToolsService } from './tools.service';

const CHAT: Chat = {
  id: 'loja',
  title: 'Conferir a loja',
  runtime: {
    provider: 'claude-code',
    model: 'claude-sonnet-5-5',
    effort: 'medium',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
  createdAt: '2026-11-28T12:00:00.000Z',
};

/** As ferramentas de um chat com uma interface esperando os pedidos. */
function attended() {
  const clock = new FixedMock();
  const transport = new RecordedMock();
  const relay = new RelayRepository(clock, transport);
  transport.arrive(CAPABILITIES.pilot, 'ui-1');
  const tools = new ToolsService(relay, new DriveService(relay, clock)).execute(CHAT);
  const named = (name: string) => tools.find((tool) => tool.name === name);
  /** Os pedidos que foram à interface, na ordem. */
  const sent = () => transport.published.map((item) => item.data);
  return { relay, sent, tools, named };
}

describe('ToolsService (browser)', () => {
  test('[TOOL0-BUS-U01] without an interface offering the browser, the chat takes no browser tool', () => {
    const relay = new RelayRepository(new FixedMock(), new RecordedMock());
    expect(
      new ToolsService(relay, new DriveService(relay, new FixedMock())).execute(CHAT),
    ).toStrictEqual([]);
  });

  test('[TOOL0-BUS-U02] with an interface, the chat takes all the browser tools, in English', () => {
    const { tools } = attended();
    expect(tools.map((tool) => tool.name)).toStrictEqual([
      'browser_tabs',
      'browser_navigate',
      'browser_read',
      'browser_screenshot',
      'browser_click',
      'browser_type',
      'browser_press',
      'browser_scroll',
      'browser_evaluate',
      'browser_logs',
      'browser_wait',
    ]);
    expect(tools.every((tool) => tool.description.length > 40)).toBe(true);
  });

  test('[TOOL0-BUS-U03] a tool becomes the command of the chat to the browser, and the reply is what the model reads', async () => {
    const { relay, sent, named } = attended();
    const replied = named('browser_navigate')?.start({ url: 'localhost:5173', tab: 'b2' });
    expect(sent()).toStrictEqual([
      {
        pilot: 'ui-1',
        command: {
          id: 'loja-t1',
          owner: { chat: 'loja', title: 'Conferir a loja' },
          tab: 'b2',
          action: { kind: 'navigate', to: 'localhost:5173' },
        },
      },
    ]);
    relay.answer('loja-t1', { text: 'Carregou: http://localhost:5173/ — Loja' });
    expect(await replied).toBe('Carregou: http://localhost:5173/ — Loja');
  });

  test('[TOOL0-BUS-U04] a screenshot comes back as text and image', async () => {
    const { relay, named } = attended();
    const replied = named('browser_screenshot')?.start({});
    const image = { mediaType: 'image/jpeg' as const, data: '/9j/AA==' };
    relay.answer('loja-t1', { text: 'Captura da aba b1', image });
    expect(await replied).toStrictEqual({ text: 'Captura da aba b1', image });
  });

  test('[TOOL0-BUS-U05] each tool sends only what it was given, with the defaults left to the browser', async () => {
    const { sent: commands, named } = attended();
    const sent = async (name: string, input: Record<string, unknown>) => {
      void named(name)?.start(input);
      await Promise.resolve();
      return browserEvents.command.data.parse(commands().at(-1)).command.action;
    };
    expect(await sent('browser_tabs', {})).toStrictEqual({ kind: 'tabs' });
    expect(await sent('browser_tabs', { action: 'open', url: 'a.com' })).toStrictEqual({
      kind: 'open',
      url: 'a.com',
    });
    expect(await sent('browser_tabs', { action: 'close', tab: 'b3' })).toStrictEqual({
      kind: 'close',
    });
    expect(await sent('browser_read', { find: 'Comprar' })).toStrictEqual({
      kind: 'read',
      find: 'Comprar',
    });
    expect(await sent('browser_click', { x: 10, y: 20, double: true })).toStrictEqual({
      kind: 'click',
      x: 10,
      y: 20,
      double: true,
    });
    expect(
      await sent('browser_type', { text: 'ana', ref: 'e3', clear: true, submit: true }),
    ).toStrictEqual({ kind: 'type', text: 'ana', ref: 'e3', clear: true, submit: true });
    expect(await sent('browser_press', { key: 'Enter' })).toStrictEqual({
      kind: 'press',
      key: 'Enter',
    });
    expect(await sent('browser_scroll', { direction: 'down', amount: 2, ref: 'e1' })).toStrictEqual(
      {
        kind: 'scroll',
        direction: 'down',
        amount: 2,
        ref: 'e1',
      },
    );
    expect(await sent('browser_evaluate', { script: 'document.title' })).toStrictEqual({
      kind: 'evaluate',
      script: 'document.title',
    });
    expect(
      await sent('browser_logs', { source: 'network', errors: true, filter: 'api' }),
    ).toStrictEqual({ kind: 'logs', source: 'network', errors: true, filter: 'api' });
    expect(await sent('browser_wait', { text: 'Pago', seconds: 5 })).toStrictEqual({
      kind: 'wait',
      text: 'Pago',
      seconds: 5,
    });
  });

  test('[TOOL0-BUS-U06] an input that does not fit, or a tab that is not one, is told to the model without asking the browser', async () => {
    const { named, sent } = attended();
    expect(await named('browser_navigate')?.start({})).toBe(
      'A entrada não serve para browser_navigate.',
    );
    expect(await named('browser_click')?.start({ ref: 'botão' })).toBe(
      'A entrada não serve para browser_click.',
    );
    expect(await named('browser_read')?.start({ tab: 'aba-1' })).toBe(
      'Essa aba não existe: veja os ids com browser_tabs.',
    );
    expect(sent()).toStrictEqual([]);
  });
});
