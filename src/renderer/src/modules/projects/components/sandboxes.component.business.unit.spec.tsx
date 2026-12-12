import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { Text } from '../../../design-system/primitives/text.primitive';
import { SandboxesComponent } from './sandboxes.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** Quantos rodam e quantos estão a caminho, como o servidor conta. */
interface Tally {
  readonly running: number;
  readonly moving: number;
}

/** A ponte de verdade, com os sandboxes e as contagens dados, anotando cada chamada. */
function mainAnswering(sandboxes: readonly Sandbox[], tally: Tally): Call[] {
  const calls: Call[] = [];
  const answers: Record<string, unknown> = {
    'sandboxes:list': ok({ sandboxes, limits: {} }),
    'sandboxes:tally': ok({ ...tally, up: tally.running + tally.moving }),
    'browser:open': ok({ tabs: [], active: null }),
  };
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const shop = '/home/ana/loja';
const login: Sandbox = {
  id: 'login',
  kind: 'sandbox',
  project: shop,
  name: 'login',
  path: '/home/ana/.verbo-ade/sandboxes/login',
  from: 'main',
  branch: 'verbo/login',
  ports: { PORT: 4100, API_PORT: 4101 },
  status: 'running',
  url: 'http://localhost:4100',
  error: null,
  chat: 'chat-1',
};
const rising: Sandbox = {
  ...login,
  id: 'carrinho',
  name: 'carrinho',
  branch: null,
  status: 'starting',
  url: null,
  chat: undefined,
};
const stopped: Sandbox = { ...login, id: 'parado', status: 'stopped' };
const elsewhere: Sandbox = { ...login, id: 'blog', project: '/home/ana/blog' };
/** O que foi pedido ao item. */
const asked: string[] = [];

describe('SandboxesComponent', () => {
  test('[SBXS-BUS-U01] with sandboxes up or on the way, the item says how many are up beside its name and, in an icon, how many change; pressing it with several opens the list', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering([login, rising, stopped, elsewhere], { running: 1, moving: 1 });
    asked.splice(0);
    const { container, unmount } = render(
      <SandboxesComponent onOpen={(id) => asked.push(id ?? 'lista')} project={shop} />,
    );
    const item = await within(container).findByRole('button', {
      name: 'Sandboxes 1 no ar · 1 mudando',
    });
    expect(item.textContent).toBe('Sandboxes991991');
    fireEvent.click(item);
    expect(asked).toStrictEqual(['lista']);
    unmount();
    document.documentElement.lang = 'en';
  });

  test('[SBXS-BUS-U02] focusing the item shows each one as wide as it: its state, the face of the chat that raised it, its branch, the ports when up (opening in the app browser) and the button that opens it', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering([login, rising], { running: 1, moving: 1 });
    asked.splice(0);
    const { container, unmount } = render(
      <SandboxesComponent
        faceOf={(chat) => <Text inline>{`[${chat}]`}</Text>}
        onBrowse={() => asked.push('navegador')}
        onOpen={(id) => asked.push(id ?? 'lista')}
        project={shop}
      />,
    );
    fireEvent.focus(await within(container).findByRole('button', { name: /^Sandboxes \d/ }));
    const card = within(await within(container).findByRole('tooltip'));
    expect(card.getAllByRole('button').map((one) => one.getAttribute('aria-label'))).toStrictEqual([
      'Open port 4100 in the browser',
      'Open port 4101 in the browser',
      'Open verbo/login',
      'Open carrinho',
    ]);
    expect(card.getByText('[chat-1]').tagName).toBe('SPAN');
    fireEvent.click(card.getByRole('button', { name: 'Open port 4101 in the browser' }));
    fireEvent.click(card.getByRole('button', { name: 'Open carrinho' }));
    expect(asked).toStrictEqual(['navegador', 'carrinho']);
    expect(calls.at(-1)).toStrictEqual({
      channel: 'browser:open',
      input: { url: 'http://localhost:4101' },
    });
    unmount();
  });

  test('[SBXS-BUS-U03] a single sandbox opens itself; with none up or on the way, only the item shows with a zero, and it opens the list', async () => {
    document.documentElement.lang = 'en';
    mainAnswering([login], { running: 1, moving: 0 });
    asked.splice(0);
    const one = render(
      <SandboxesComponent onOpen={(id) => asked.push(id ?? 'lista')} project={shop} />,
    );
    fireEvent.click(await within(one.container).findByRole('button', { name: 'Sandboxes 1 up' }));
    expect(asked).toStrictEqual(['login']);
    one.unmount();
    mainAnswering([stopped, elsewhere], { running: 0, moving: 0 });
    const none = render(
      <SandboxesComponent onOpen={(id) => asked.push(id ?? 'lista')} project={shop} />,
    );
    const idle = await within(none.container).findByRole('button', { name: 'Sandboxes' });
    expect(idle.textContent).toBe('Sandboxes990');
    fireEvent.click(idle);
    expect(asked).toStrictEqual(['login', 'lista']);
    none.unmount();
  });

  test('[SBXS-BUS-U04] a sandbox up with many ports and a long branch shows every port as its own button below the name, and the whole branch on hover', async () => {
    document.documentElement.lang = 'en';
    const branch = 'verbo/checkout-with-the-new-payment-provider-and-the-coupons-of-the-holidays';
    const crowded: Sandbox = {
      ...login,
      branch,
      ports: {
        PORT: 4100,
        API_PORT: 4101,
        WEB_PORT: 4102,
        ADMIN_PORT: 4103,
        DOCS_PORT: 4104,
        MAIL_PORT: 4105,
        STORYBOOK_PORT: 4106,
        METRICS_PORT: 4107,
      },
    };
    const calls = mainAnswering([crowded], { running: 1, moving: 0 });
    asked.splice(0);
    const { container, unmount } = render(
      <SandboxesComponent
        onBrowse={() => asked.push('navegador')}
        onOpen={(id) => asked.push(id ?? 'lista')}
        project={shop}
      />,
    );
    fireEvent.focus(await within(container).findByRole('button', { name: 'Sandboxes 1 up' }));
    const card = within(await within(container).findByRole('tooltip'));
    expect(card.getAllByRole('button').map((one) => one.getAttribute('aria-label'))).toStrictEqual([
      'Open port 4100 in the browser',
      'Open port 4101 in the browser',
      'Open port 4102 in the browser',
      'Open port 4103 in the browser',
      'Open port 4104 in the browser',
      'Open port 4105 in the browser',
      'Open port 4106 in the browser',
      'Open port 4107 in the browser',
      `Open ${branch}`,
    ]);
    const last = card.getByRole('button', { name: 'Open port 4107 in the browser' });
    expect(last.parentElement?.getAttribute('class')).toBe('flex flex-wrap items-center');
    fireEvent.click(last);
    expect(asked).toStrictEqual(['navegador']);
    expect(calls.at(-1)).toStrictEqual({
      channel: 'browser:open',
      input: { url: 'http://localhost:4107' },
    });
    expect(card.getByText(branch).getAttribute('title')).toBe(branch);
    unmount();
  });

  test('[SBXS-BUS-U05] how many are on the way keeps the width of two digits, 1 or 12: what comes after does not move', async () => {
    document.documentElement.lang = 'en';
    const workshop = { ...rising, id: 'oficina', project: '/home/ana/oficina' };
    const studio = { ...rising, id: 'estudio', project: '/home/ana/estudio' };
    mainAnswering([workshop, studio], { running: 3, moving: 1 });
    const few = render(<SandboxesComponent onOpen={() => {}} project="/home/ana/oficina" />);
    const one = await within(few.container).findByText('1');
    expect(one.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>1</span>',
    );
    mainAnswering([workshop, studio], { running: 3, moving: 12 });
    const many = render(<SandboxesComponent onOpen={() => {}} project="/home/ana/estudio" />);
    const twelve = await within(many.container).findByText('12');
    expect(twelve.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>12</span>',
    );
    many.unmount();
    few.unmount();
  });
});
