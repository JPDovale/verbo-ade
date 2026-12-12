import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { Text } from '../../../design-system/primitives/text.primitive';
import { QueueComponent } from './queue.component';

/** A ponte de verdade, com a fila respondendo o que se der. */
function mainAnswering(answers: Record<string, unknown>): void {
  window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
}

const shop = '/home/ana/loja';
const running: TestRun = {
  id: 't-t1',
  project: shop,
  source: shop,
  branch: 'main',
  commit: 'abc123',
  base: null,
  suites: ['unit', 'e2e'],
  requester: 'chat-1',
  agent: 'vega',
  status: 'running',
  slot: 1,
  ahead: 0,
  created: '2026-11-26T12:00:00.000Z',
  started: '2026-11-26T12:00:00.000Z',
  finished: null,
  results: [{ suite: 'unit', status: 'failed', code: 1, seconds: 2, tail: '' }],
  error: null,
};
const byChat: TestRun = {
  ...running,
  id: 't-t2',
  agent: undefined,
  requester: 'chat-2',
  status: 'queued',
  slot: null,
  results: [],
  started: null,
};
const byYou: TestRun = { ...byChat, id: 't-t3', requester: null, ahead: 1 };
/** Os títulos dos chats que se sabem. */
const titles = new Map([['chat-2', 'Fix the login']]);
/** O que pressionar a linha abriu. */
const pressed: string[] = [];
const press = (): void => {
  pressed.push('tests');
};
/** A fila como o servidor a entrega: em ordem, com as falhas e as baterias contadas. */
const LIVE = ok({
  running: [{ ...running, failed: 1 }],
  queued: [
    { ...byChat, failed: 0 },
    { ...byYou, failed: 0 },
  ],
  suites: { passed: 0, failed: 1, pending: 5 },
});
const WAITING = ok({
  running: [],
  queued: [{ ...byChat, failed: 0 }],
  suites: { passed: 0, failed: 0, pending: 2 },
});
const EMPTY = ok({ running: [], queued: [], suites: { passed: 0, failed: 0, pending: 0 } });

describe('QueueComponent', () => {
  test('[QUEU0-BUS-U01] with something live, an item says in icons how many run, wait, how many suites went and failed; pressing it opens the tests', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering({ 'tests:queue': LIVE });
    pressed.splice(0);
    const { container, unmount } = render(<QueueComponent onOpen={press} project={shop} />);
    const line = await within(container).findByRole('button', {
      name: 'Testes 1 rodando · 2 na fila · 5 baterias faltam · 1 falha',
    });
    expect(line.textContent).toBe('Testes9919926/61/6991');
    fireEvent.click(line);
    expect(pressed).toStrictEqual(['tests']);
    expect(within(container).getByRole('status').getAttribute('aria-label')).toBe(
      '1 rodando · 2 na fila · 5 baterias faltam · 1 falha',
    );
    unmount();
    document.documentElement.lang = 'en';
  });

  test('[QUEU0-BUS-U02] focusing the item shows each live run in a wide card: the face and name of who asked, its turn or its suites, and its failures', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({ 'tests:queue': LIVE });
    const { container, unmount } = render(
      <QueueComponent
        faceOf={(chat) => <Text inline>{`[${chat}]`}</Text>}
        onOpen={press}
        project={shop}
        titleOf={(chat) => titles.get(chat)}
      />,
    );
    fireEvent.focus(await within(container).findByRole('button', { name: /^Tests 1 running/ }));
    const card = await within(container).findByRole('tooltip');
    expect(card.textContent).toBe('[chat-1]vega2/21/2991[chat-2]Fix the login#99#1you#99#2');
    expect(card.getAttribute('class')).toBe(
      'anchored flex flex-col rounded-xl border border-line bg-canvas text-left text-xs text-text w-80 gap-3 overflow-x-hidden p-3',
    );
    unmount();
  });

  test('[QUEU0-BUS-U03] only waiting runs show no working sign; a chat without a title or face shows its id', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({ 'tests:queue': WAITING });
    const { container, unmount } = render(<QueueComponent onOpen={press} project={shop} />);
    const line = await within(container).findByRole('button', {
      name: 'Tests 1 queued · 2 suites left',
    });
    expect(line.textContent).toBe('Tests9909912/20/2');
    expect(within(container).queryByRole('status')).toBe(null);
    fireEvent.focus(line);
    expect((await within(container).findByRole('tooltip')).textContent).toBe('chat-2#99#1');
    unmount();
  });

  test('[QUEU0-BUS-U04] nothing live, or a queue that does not come, shows only the item of the tests with a zero, that still opens them', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = { 'tests:queue': EMPTY };
    mainAnswering(answers);
    pressed.splice(0);
    const { container, unmount } = render(<QueueComponent onOpen={press} project={shop} />);
    await waitFor(() =>
      expect(within(container).getByRole('button', { name: 'Tests' }).textContent).toBe('Tests990'),
    );
    fireEvent.click(within(container).getByRole('button', { name: 'Tests' }));
    expect(pressed.length).toBe(1);
    answers['tests:queue'] = fail({ code: 'io-failed', message: 'sem fila' });
    const other = render(<QueueComponent onOpen={press} project="/home/ana/outra" />);
    await waitFor(() =>
      expect(within(other.container).getByRole('button').textContent).toBe('Tests990'),
    );
    expect(within(container).queryByRole('status')).toBe(null);
    other.unmount();
    unmount();
  });

  test('[QUEU0-BUS-U05] a run that waits only for the limit of the machine says so before its turn; one that waits for its project does not', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'tests:queue': ok({
        running: [],
        queued: [
          { ...byChat, failed: 0, waitsFor: 'machine' },
          { ...byYou, failed: 0, waitsFor: 'project' },
        ],
        suites: { passed: 0, failed: 0, pending: 4 },
      }),
    });
    const { container, unmount } = render(<QueueComponent onOpen={press} project={shop} />);
    fireEvent.focus(
      await within(container).findByRole('button', { name: 'Tests 2 queued · 4 suites left' }),
    );
    expect((await within(container).findByRole('tooltip')).textContent).toBe(
      'chat-2In the machine queue#99#1you#99#2',
    );
    unmount();
  });

  test('[QUEU0-BUS-U06] the run in the machine queue in Portuguese', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering({
      'tests:queue': ok({
        running: [],
        queued: [{ ...byYou, failed: 0, ahead: 0, waitsFor: 'machine' }],
        suites: { passed: 0, failed: 0, pending: 2 },
      }),
    });
    const { container, unmount } = render(<QueueComponent onOpen={press} project={shop} />);
    fireEvent.focus(
      await within(container).findByRole('button', {
        name: 'Testes 1 na fila · 2 baterias faltam',
      }),
    );
    expect((await within(container).findByRole('tooltip')).textContent).toBe(
      'vocêNa fila da máquina#99#1',
    );
    unmount();
    document.documentElement.lang = 'en';
  });

  test('[QUEU0-BUS-U07] a long chat title or agent name is cut in the card and shows whole on hover', async () => {
    document.documentElement.lang = 'en';
    const title =
      'Fix the login of the shop when the session expires in the middle of the checkout and the cart';
    const agent = 'reviewer-of-the-checkout-flow-and-of-the-payments-with-a-very-long-name';
    const long = new Map([['chat-2', title]]);
    mainAnswering({
      'tests:queue': ok({
        running: [{ ...running, agent, failed: 0 }],
        queued: [{ ...byChat, failed: 0 }],
        suites: { passed: 0, failed: 0, pending: 4 },
      }),
    });
    const { container, unmount } = render(
      <QueueComponent onOpen={press} project={shop} titleOf={(chat) => long.get(chat)} />,
    );
    fireEvent.focus(await within(container).findByRole('button', { name: /^Tests 1 running/ }));
    const card = within(await within(container).findByRole('tooltip'));
    expect([agent, title].map((name) => card.getByText(name).getAttribute('title'))).toStrictEqual([
      agent,
      title,
    ]);
    expect(card.getByText(title).getAttribute('class')).toBe('min-w-0 truncate text-xs text-text');
    unmount();
  });

  test('[QUEU0-BUS-U08] how many wait keeps the width of two digits, 2 or 12: the numbers after it do not move', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({ 'tests:queue': ok({ ...WAITING.value, queued: [byChat, byYou] }) });
    const few = render(<QueueComponent onOpen={press} project={shop} />);
    const two = await within(few.container).findByRole('button', { name: /^Tests 2 queued/ });
    expect(two.children[3]?.firstElementChild?.lastElementChild?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>2</span>',
    );
    mainAnswering({
      'tests:queue': ok({
        ...WAITING.value,
        queued: Array.from({ length: 12 }, (_, index) => ({
          ...byChat,
          id: `t-q${String(index)}`,
        })),
      }),
    });
    const many = render(<QueueComponent onOpen={press} project="/home/ana/outra" />);
    const twelve = await within(many.container).findByRole('button', { name: /^Tests 12 queued/ });
    expect(twelve.children[3]?.firstElementChild?.lastElementChild?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>12</span>',
    );
    many.unmount();
    few.unmount();
  });
});
