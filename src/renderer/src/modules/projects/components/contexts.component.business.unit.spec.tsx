import { act, fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import type { Fleet, Machine } from '../../machines/hooks/use-fleet.hook';
import { useContexts } from '../hooks/use-contexts.hook';
import { usePlace } from '../hooks/use-place.hook';
import { ContextsComponent, type ContextsProps } from './contexts.component';

const shop: Project = { path: '/home/ana/loja', name: 'Loja', person: 'ana' };
const blog: Project = { path: '/home/ana/blog', name: 'Blog', person: null };
const api: Project = { path: '/repos/api', name: 'api', person: 'ana', primary: shop.path };

/** A ponte de verdade, com os projetos dados (mudáveis), nenhum sandbox e nenhuma outra pasta. */
function mainAnswering(answers: Record<string, unknown>): void {
  localStorage.clear();
  document.documentElement.lang = 'en';
  window.verbo = bridgeOf(verboContracts, (channel) =>
    Promise.resolve(
      {
        'sandboxes:list': ok({ sandboxes: [] }),
        'projects:folders': ok({ folders: [], primary: null }),
        ...answers,
      }[channel],
    ),
  );
}

/** Um sinal de estado por contexto, como os chats dariam (a loja pede aprovação; o blog, nada). */
const MARKS: Readonly<Record<string, string>> = { [shop.path]: 'Waiting for your approval' };

/** O sinal de um contexto, se ele tem um. */
function markOf(key: string) {
  return MARKS[key] && <Dot label={MARKS[key]} tone="amber" />;
}

/**
 * O sinal de cada contexto das máquinas fora de foco, pela máquina e pela chave: a loja da fazenda
 * pede aprovação, a Pessoal dela uma resposta; o blog daqui tem um chat terminado; e a Pessoal da nuvem
 * (sem conexão) pede aprovação.
 */
const FAR_MARKS: Readonly<Record<string, string>> = {
  [`fazenda ${shop.path}`]: 'Waiting for your approval',
  'fazenda ': 'Waiting for your answer',
  [`local ${blog.path}`]: 'Finished, unread',
  [`fazenda ${blog.path}`]: 'Waiting for your approval',
  'nuvem ': 'Waiting for your approval',
};

/** O sinal de um contexto de uma máquina, se ele tem um. */
function markOn(machine: string, key: string) {
  const at = `${machine} ${key}`;
  return FAR_MARKS[at] && <Dot label={FAR_MARKS[at]} tone="amber" />;
}

/** O sinal mais urgente de cada máquina: todas têm um, para se ver quais o mostram. */
const MACHINE_MARKS: Readonly<Record<string, string>> = {
  local: 'Finished, unread',
  fazenda: 'Waiting for your answer',
  nuvem: 'Waiting for your approval',
};

/** O sinal de uma máquina, se ela tem um. */
function machineMarkOf(machine: string) {
  return MACHINE_MARKS[machine] && <Dot label={MACHINE_MARKS[machine]} tone="violet" />;
}

/** O que cada rótulo de grupo da faixa mostra: os nomes dos sinais dele, na ordem. */
function labelsOf(view: ReturnType<typeof within>): (string | null)[][] {
  return Array.from(
    view.getByRole('group', { name: 'Contexts' }).querySelectorAll(':scope > span'),
    (label: Element) =>
      Array.from(label.querySelectorAll('svg[role="img"]'), (sign: Element) =>
        sign.getAttribute('aria-label'),
      ),
  );
}

/**
 * A forma de cada rótulo de grupo da faixa: as classes dele e, na ordem, o tipo e as classes de cada
 * parte (a divisória, o ponto da conexão, o lugar do sinal e o nome).
 */
function partsOfLabels(view: ReturnType<typeof within>): string[][] {
  return Array.from(
    view.getByRole('group', { name: 'Contexts' }).querySelectorAll(':scope > span'),
    (label: Element) => [
      String(label.getAttribute('class')),
      ...Array.from(
        label.children,
        (part: Element) => `${part.tagName.toLowerCase()}:${String(part.getAttribute('class'))}`,
      ),
    ],
  );
}

/** A faixa com o lugar e os contextos de verdade, e embaixo o que a barra mostraria. */
function Harness({ browsing }: { readonly browsing?: readonly string[] }) {
  const place = usePlace();
  const contexts = useContexts(place);
  return (
    <>
      <ContextsComponent browsing={browsing} contexts={contexts} markOf={markOf} place={place} />
      <output>{place.current?.name ?? '~'}</output>
    </>
  );
}

const server = { id: 'srv-1', name: 'notebook', version: '0.0.6', build: 'abc' };

const here: Machine = {
  id: 'local',
  name: 'notebook',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server,
};

const farm: Machine = {
  id: 'fazenda',
  name: 'Fazenda',
  local: false,
  address: 'ana@fazenda',
  state: 'connected',
  error: null,
  server,
};

const cloud: Machine = { ...farm, id: 'nuvem', name: 'Nuvem', state: 'offline', server: null };

/** O que a faixa pediu: trocar o foco (para qual máquina, com o quê) ou ir às Configurações. */
const asked: string[] = [];

/**
 * A faixa com as máquinas dadas (a local em foco), o lugar e os contextos de verdade, e embaixo se o
 * lugar ainda carrega.
 */
function Fleeted({
  list,
  markOn: far,
  machineMarkOf: machineMark,
}: { readonly list: readonly Machine[] } & Pick<ContextsProps, 'markOn' | 'machineMarkOf'>) {
  const place = usePlace();
  const contexts = useContexts(place);
  return (
    <>
      <ContextsComponent
        contexts={contexts}
        machineMarkOf={machineMark}
        markOn={far}
        machines={{
          list,
          several: list.some((machine) => !machine.local),
          focused: 'local',
          arriving: undefined,
          entry: undefined,
          focus: (machine, entry) => asked.push(`${machine} ${JSON.stringify(entry)}`),
        }}
        markOf={markOf}
        onManage={() => asked.push('manage')}
        place={place}
      />
      <output>{String(place.loading)}</output>
    </>
  );
}

/** A faixa sem lugar enquanto o foco vai da local para a fazenda, com o pedido dado. */
function Arriving({
  entry,
  markOn: far,
  machineMarkOf: machineMark,
}: { readonly entry: Fleet['entry'] } & Pick<ContextsProps, 'markOn' | 'machineMarkOf'>) {
  return (
    <ContextsComponent
      machineMarkOf={machineMark}
      markOn={far}
      machines={{
        list: [here, farm],
        several: true,
        focused: undefined,
        arriving: 'fazenda',
        entry,
        focus: () => {},
      }}
    />
  );
}

/** O que a faixa tem, na ordem: cada rótulo de grupo, aba e botão, com o nome (ou o texto) dele. */
function partsOf(container: HTMLElement): string[] {
  const strip = within(container).getByRole('group', { name: 'Contexts' });
  return Array.from(
    strip.children,
    (part) =>
      `${part.tagName}:${part.getAttribute('title') ?? part.getAttribute('aria-label') ?? part.textContent}`,
  );
}

/** As abas da faixa: o nome, quantos sinais tem e se é a atual. */
function tabsOf(view: ReturnType<typeof within>): string[] {
  return within(view.getByRole('group', { name: 'Contexts' }))
    .getAllByRole('button')
    .map(
      (tab) =>
        `${tab.textContent}:${tab.querySelectorAll('svg[role="img"]').length}:${String(tab.getAttribute('aria-current'))}`,
    );
}

describe('ContextsComponent', () => {
  test('[CONT1-BUS-U01] the personal tab comes first, then a tab per open project in order, with the current one highlighted and the + last; a project that is a folder of another has no tab', async () => {
    mainAnswering({ 'projects:list': ok({ projects: [shop, api, blog], invalid: [] }) });
    const view = within(render(<Harness />).container);
    await view.findByRole('group', { name: 'Contexts' });
    expect(tabsOf(view)).toStrictEqual([
      'Personal:0:page',
      'LojaWaiting for your approval:1:null',
      'Blog:0:null',
      ':0:null',
    ]);
    expect(view.getByRole('button', { name: 'New context' }).tagName).toBe('BUTTON');
    expect(view.queryByText('api')).toBe(null);
  });

  test('[CONT1-BUS-U02] pressing a tab chooses its context, which is remembered and highlighted', async () => {
    mainAnswering({ 'projects:list': ok({ projects: [shop, blog], invalid: [] }) });
    const { container } = render(<Harness />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Blog' }));
    expect(container.querySelector('output')?.textContent).toBe('Blog');
    expect(view.getByRole('button', { name: 'Blog' }).getAttribute('aria-current')).toBe('page');
    expect(localStorage.getItem('verbo-ade.place')).toBe(blog.path);
    fireEvent.click(view.getByRole('button', { name: 'Personal' }));
    expect(container.querySelector('output')?.textContent).toBe('~');
    expect(localStorage.getItem('verbo-ade.place')).toBe('');
  });

  test('[CONT1-BUS-U03] the + asks the system for a folder and chooses the project that opened, which gains its tab', async () => {
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [], invalid: [] }),
      'window:folder': ok({ path: shop.path }),
      'projects:add': ok(shop),
    };
    mainAnswering(answers);
    const { container } = render(<Harness />);
    const view = within(container);
    const add = await view.findByRole('button', { name: 'New context' });
    answers['projects:list'] = ok({ projects: [shop], invalid: [] });
    fireEvent.click(add);
    await waitFor(() => expect(container.querySelector('output')?.textContent).toBe('Loja'));
    expect(tabsOf(view)).toStrictEqual(['Personal:0:null', 'Loja:0:page', ':0:null']);
  });

  test('[CONT1-BUS-U04] a context that is not the current one shows the sign of its chats and of an agent using the browser; the current one shows none', async () => {
    mainAnswering({ 'projects:list': ok({ projects: [shop, blog], invalid: [] }) });
    const view = within(render(<Harness browsing={[blog.path, shop.path, '']} />).container);
    await view.findByRole('group', { name: 'Contexts' });
    expect(view.getAllByRole('img', { name: 'An agent is using the browser' })).toHaveLength(2);
    expect(view.getByRole('img', { name: 'Waiting for your approval' }).closest('button')).toBe(
      view.getByTitle('Loja'),
    );
    expect(view.getByTitle('Personal').querySelector('svg[role="img"]')).toBe(null);
    fireEvent.click(view.getByTitle('Loja'));
    expect(view.queryByRole('img', { name: 'Waiting for your approval' })).toBe(null);
    expect(
      view.getByTitle('Personal').querySelector('svg[role="img"]')?.getAttribute('aria-label'),
    ).toBe('An agent is using the browser');
  });

  test('[CONT1-BUS-U05] while the projects have not come, the strip waits', () => {
    localStorage.clear();
    window.verbo = bridgeOf(verboContracts, () => new Promise(() => {}));
    const { container } = render(<Harness />);
    expect(within(container).queryByRole('group')).toBe(null);
    expect(within(container).queryByRole('button')).toBe(null);
  });

  test('[CONT1-BUS-U06] with only the local machine on the list, the strip is exactly the one without machines: no group name, no divider', async () => {
    mainAnswering({ 'projects:list': ok({ projects: [shop], invalid: [] }) });
    const plain = within(render(<Harness />).container);
    await plain.findByRole('group', { name: 'Contexts' });
    const fleeted = render(<Fleeted list={[here]} />).container;
    const listed = within(fleeted);
    await listed.findByRole('group', { name: 'Contexts' });
    expect(partsOf(fleeted)).toStrictEqual([
      'DIV:Personal',
      'DIV:LojaWaiting for your approval',
      'BUTTON:New context',
    ]);
    expect(listed.getByRole('group', { name: 'Contexts' }).innerHTML).toBe(
      plain.getByRole('group', { name: 'Contexts' }).innerHTML,
    );
  });

  test('[CONT1-BUS-U07] with remote machines, a group per machine in their order: the name with the dot of the connection, its tabs and its +; a divider before every group but the first', async () => {
    mainAnswering({
      'projects:list': ok({ projects: [shop], invalid: [] }),
      'remotes:projects': ok({ projects: [blog, api], invalid: [] }),
    });
    const { container } = render(<Fleeted list={[here, farm]} />);
    const view = within(container);
    await view.findByRole('button', { name: 'Blog' });
    expect(partsOf(container)).toStrictEqual([
      'SPAN:notebook',
      'DIV:Personal',
      'DIV:LojaWaiting for your approval',
      'BUTTON:New context',
      'SPAN:Fazenda',
      'DIV:Personal',
      'DIV:Blog',
      'BUTTON:New context on Fazenda',
    ]);
    const labels = Array.from(
      view.getByRole('group', { name: 'Contexts' }).querySelectorAll(':scope > span'),
    );
    expect(labels.map((label) => label.className)).toStrictEqual([
      'flex h-7 shrink-0 items-center gap-1.5 px-1 text-xs text-muted',
      'flex h-7 shrink-0 items-center gap-1.5 px-1 text-xs text-faint',
    ]);
    expect(labels.map((label) => label.querySelectorAll('[aria-hidden]').length)).toStrictEqual([
      0, 1,
    ]);
    expect(
      labels.map((label) => label.querySelector('svg[role="img"]')?.getAttribute('aria-label')),
    ).toStrictEqual(['Connected', 'Connected']);
    expect(
      view.getAllByTitle('Personal').map((tab) => tab.getAttribute('aria-current')),
    ).toStrictEqual(['page', null]);
    expect(view.getByTitle('Blog').querySelector('svg[role="img"]')).toBe(null);
    expect(view.queryByText('api')).toBe(null);
  });

  test('[CONT1-BUS-U08] pressing a tab of another machine asks to focus that machine on that context, and its + asks for a new project there; the tabs of the machine in focus still choose here', async () => {
    asked.length = 0;
    mainAnswering({
      'projects:list': ok({ projects: [shop], invalid: [] }),
      'remotes:projects': ok({ projects: [blog], invalid: [] }),
    });
    const { container } = render(<Fleeted list={[here, farm]} />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Blog' }));
    fireEvent.click(view.getAllByTitle('Personal')[1] ?? container);
    fireEvent.click(view.getByRole('button', { name: 'New context on Fazenda' }));
    expect(asked).toStrictEqual([
      'fazenda {"kind":"context","key":"/home/ana/blog"}',
      'fazenda {"kind":"context","key":""}',
      'fazenda {"kind":"open"}',
    ]);
    fireEvent.click(view.getByTitle('Loja'));
    expect(view.getByTitle('Loja').getAttribute('aria-current')).toBe('page');
    expect(asked).toHaveLength(3);
  });

  test('[CONT1-BUS-U09] a machine that is not connected has its tabs dimmed, and pressing them or its + leads to the machines in Settings, without changing the focus', async () => {
    asked.length = 0;
    mainAnswering({ 'projects:list': ok({ projects: [], invalid: [] }) });
    const { container } = render(<Fleeted list={[here, farm, cloud]} />);
    const view = within(container);
    await view.findByRole('button', { name: 'New context on Nuvem' });
    expect(partsOf(container)).toStrictEqual([
      'SPAN:notebook',
      'DIV:Personal',
      'BUTTON:New context',
      'SPAN:Fazenda',
      'DIV:Personal',
      'BUTTON:New context on Fazenda',
      'SPAN:Nuvem',
      'DIV:Personal',
      'BUTTON:New context on Nuvem',
    ]);
    const tabs = view.getAllByTitle('Personal').map((tab) => tab.parentElement?.className);
    expect(tabs).toStrictEqual([
      'flex h-7 max-w-48 min-w-28 shrink-0 items-center gap-1 rounded-md pr-0.5 pl-2 text-xs transition-colors bg-line text-text',
      'flex h-7 max-w-48 min-w-28 shrink-0 items-center gap-1 rounded-md pr-0.5 pl-2 text-xs transition-colors text-muted hover:bg-line hover:text-text',
      'flex h-7 max-w-48 min-w-28 shrink-0 items-center gap-1 rounded-md pr-0.5 pl-2 text-xs transition-colors text-muted hover:bg-line hover:text-text opacity-50',
    ]);
    expect(
      view
        .getByText('Nuvem')
        .parentElement?.querySelector('svg[role="img"]')
        ?.getAttribute('aria-label'),
    ).toBe('No answer');
    fireEvent.click(view.getAllByTitle('Personal')[2] ?? container);
    fireEvent.click(view.getByRole('button', { name: 'New context on Nuvem' }));
    expect(asked).toStrictEqual(['manage', 'manage']);
  });

  test('[CONT1-BUS-U10] while the projects of the machine in focus have not come, its group shows the tabs it already showed, from its listing, with the +: the same parts and sizes as once they come', async () => {
    const projects = Promise.withResolvers<unknown>();
    mainAnswering({
      'projects:list': projects.promise,
      'remotes:projects': ok({ projects: [shop], invalid: [] }),
    });
    const { container } = render(<Fleeted list={[here, farm]} />);
    const view = within(container);
    await waitFor(() => expect(view.getAllByTitle('Loja')).toHaveLength(2));
    const waiting = partsOf(container);
    const sizes = Array.from(
      view.getByRole('group', { name: 'Contexts' }).children,
      (part) => part.className,
    );
    expect(view.getByRole('status').textContent).toBe('true');
    expect(waiting).toStrictEqual([
      'SPAN:notebook',
      'DIV:Personal',
      'DIV:LojaWaiting for your approval',
      'BUTTON:New context',
      'SPAN:Fazenda',
      'DIV:Personal',
      'DIV:Loja',
      'BUTTON:New context on Fazenda',
    ]);
    expect(tabsOf(view)).toStrictEqual([
      'Personal:0:page',
      'LojaWaiting for your approval:1:null',
      ':0:null',
      'Personal:0:null',
      'Loja:0:null',
      ':0:null',
    ]);
    await act(() => projects.resolve(ok({ projects: [shop], invalid: [] })));
    await waitFor(() => expect(view.getByRole('status').textContent).toBe('false'));
    expect(partsOf(container)).toStrictEqual(waiting);
    expect(
      Array.from(view.getByRole('group', { name: 'Contexts' }).children, (part) => part.className),
    ).toStrictEqual(sizes);
  });

  test('[CONT1-BUS-U11] with the machine in focus out of reach nothing of it is read: its group keeps only the name with the dot of the state, and the tabs of the others still lead to them', async () => {
    asked.length = 0;
    const channels: string[] = [];
    localStorage.clear();
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, (channel) => {
      channels.push(channel);
      return Promise.resolve(
        { 'remotes:projects': ok({ projects: [shop], invalid: [] }) }[channel],
      );
    });
    const { container } = render(
      <ContextsComponent
        machines={{
          list: [here, cloud],
          several: true,
          focused: 'nuvem',
          arriving: undefined,
          entry: undefined,
          focus: (machine, entry) => asked.push(`${machine} ${JSON.stringify(entry)}`),
        }}
        onManage={() => asked.push('manage')}
      />,
    );
    const view = within(container);
    await view.findByTitle('Loja');
    expect(partsOf(container)).toStrictEqual([
      'SPAN:notebook',
      'DIV:Personal',
      'DIV:Loja',
      'BUTTON:New context on notebook',
      'SPAN:Nuvem',
    ]);
    expect(
      view
        .getByText('Nuvem')
        .parentElement?.querySelector('svg[role="img"]')
        ?.getAttribute('aria-label'),
    ).toBe('No answer');
    fireEvent.click(view.getByTitle('Loja'));
    expect(asked).toStrictEqual(['local {"kind":"context","key":"/home/ana/loja"}']);
    expect(channels).toStrictEqual(['remotes:projects']);
  });

  test('[CONT1-BUS-U12] with no place and no remote machine, there is no strip at all', () => {
    window.verbo = bridgeOf(verboContracts, () => new Promise(() => {}));
    const { container } = render(
      <ContextsComponent
        machines={{
          list: [here],
          several: false,
          focused: 'local',
          arriving: undefined,
          entry: undefined,
          focus: () => {},
        }}
      />,
    );
    expect(container.innerHTML).toBe('');
  });

  test('[CONT1-BUS-U13] while neither the projects of the machine in focus nor its listing have come, its group has only the name', () => {
    localStorage.clear();
    window.verbo = bridgeOf(verboContracts, () => new Promise(() => {}));
    const { container } = render(<Fleeted list={[here, farm]} />);
    expect(partsOf(container)).toStrictEqual([
      'SPAN:notebook',
      'SPAN:Fazenda',
      'DIV:Personal',
      'BUTTON:New context on Fazenda',
    ]);
  });

  test('[CONT1-BUS-U14] a tab has the same size in the group of the machine in focus and in the one of another machine, with a sign or without', async () => {
    mainAnswering({
      'projects:list': ok({ projects: [shop], invalid: [] }),
      'remotes:projects': ok({ projects: [shop], invalid: [] }),
    });
    const { container, rerender } = render(<Fleeted list={[here, farm]} />);
    const view = within(container);
    await view.findByText('Waiting for your approval');
    const tabs = view.getAllByTitle('Loja');
    const tab =
      'flex h-7 max-w-48 min-w-28 shrink-0 items-center gap-1 rounded-md pr-0.5 pl-2 text-xs transition-colors text-muted hover:bg-line hover:text-text';
    const [mine, theirs] = tabs.map((one) => Array.from(one.children, (part) => part.className));
    expect(tabs.map((one) => one.textContent)).toStrictEqual([
      'LojaWaiting for your approval',
      'Loja',
    ]);
    expect(tabs.map((one) => one.querySelectorAll('svg[role="img"]').length)).toStrictEqual([1, 0]);
    expect(tabs.map((one) => one.parentElement?.className)).toStrictEqual([tab, tab]);
    expect(theirs).toStrictEqual(mine);
    expect(mine?.slice(1)).toStrictEqual([
      'truncate',
      'flex size-5 shrink-0 items-center justify-center gap-0.5',
    ]);
    rerender(<Fleeted list={[here, farm]} markOn={markOn} />);
    const signed = view.getAllByTitle('Loja');
    expect(signed.map((one) => one.textContent)).toStrictEqual([
      'LojaWaiting for your approval',
      'LojaWaiting for your approval',
    ]);
    expect(signed.map((one) => one.parentElement?.className)).toStrictEqual([tab, tab]);
    expect(signed.map((one) => Array.from(one.children, (part) => part.className))).toStrictEqual([
      mine,
      mine,
    ]);
  });

  test('[CONT1-BUS-U15] while the focus goes to another machine, every group shows its tabs, and the group it goes to is highlighted with the tab of the context asked', async () => {
    mainAnswering({ 'remotes:projects': ok({ projects: [blog], invalid: [] }) });
    const { container } = render(<Arriving entry={{ kind: 'context', key: blog.path }} />);
    const view = within(container);
    await waitFor(() => expect(view.getAllByTitle('Blog')).toHaveLength(2));
    expect(partsOf(container)).toStrictEqual([
      'SPAN:notebook',
      'DIV:Personal',
      'DIV:Blog',
      'BUTTON:New context on notebook',
      'SPAN:Fazenda',
      'DIV:Personal',
      'DIV:Blog',
      'BUTTON:New context on Fazenda',
    ]);
    expect(
      Array.from(
        view.getByRole('group', { name: 'Contexts' }).querySelectorAll(':scope > span'),
        (label) => label.className,
      ),
    ).toStrictEqual([
      'flex h-7 shrink-0 items-center gap-1.5 px-1 text-xs text-faint',
      'flex h-7 shrink-0 items-center gap-1.5 px-1 text-xs text-muted',
    ]);
    expect(tabsOf(view)).toStrictEqual([
      'Personal:0:null',
      'Blog:0:null',
      ':0:null',
      'Personal:0:null',
      'Blog:0:page',
      ':0:null',
    ]);
  });

  test('[CONT1-BUS-U16] while the focus goes to another machine to open a folder, or with nothing asked, its group is highlighted and no tab is', async () => {
    mainAnswering({ 'remotes:projects': ok({ projects: [blog], invalid: [] }) });
    const opening = render(<Arriving entry={{ kind: 'open' }} />);
    const view = within(opening.container);
    await waitFor(() => expect(view.getAllByTitle('Blog')).toHaveLength(2));
    expect(view.getByText('Fazenda').parentElement?.className).toBe(
      'flex h-7 shrink-0 items-center gap-1.5 px-1 text-xs text-muted',
    );
    expect(
      view.getAllByRole('button').map((button) => button.getAttribute('aria-current')),
    ).toStrictEqual([null, null, null, null, null, null]);
    opening.unmount();
    const plain = within(render(<Arriving entry={undefined} />).container);
    await waitFor(() => expect(plain.getAllByTitle('Blog')).toHaveLength(2));
    expect(
      plain.getAllByRole('button').map((button) => button.getAttribute('aria-current')),
    ).toStrictEqual([null, null, null, null, null, null]);
  });

  test('[CONT1-BUS-U17] a tab of a machine out of focus shows the sign of its chats, and the name of that machine the most urgent sign of the machine next to the dot of the connection; the machine in focus keeps its name with the dot only', async () => {
    mainAnswering({
      'projects:list': ok({ projects: [shop], invalid: [] }),
      'remotes:projects': ok({ projects: [shop, blog], invalid: [] }),
    });
    const { container } = render(
      <Fleeted list={[here, farm]} machineMarkOf={machineMarkOf} markOn={markOn} />,
    );
    const view = within(container);
    await view.findByTitle('Blog');
    expect(tabsOf(view)).toStrictEqual([
      'Personal:0:page',
      'LojaWaiting for your approval:1:null',
      ':0:null',
      'PersonalWaiting for your answer:1:null',
      'LojaWaiting for your approval:1:null',
      'BlogWaiting for your approval:1:null',
      ':0:null',
    ]);
    expect(labelsOf(view)).toStrictEqual([['Connected'], ['Connected', 'Waiting for your answer']]);
    expect(partsOf(container)).toStrictEqual([
      'SPAN:notebook',
      'DIV:Personal',
      'DIV:LojaWaiting for your approval',
      'BUTTON:New context',
      'SPAN:Fazenda',
      'DIV:PersonalWaiting for your answer',
      'DIV:LojaWaiting for your approval',
      'DIV:BlogWaiting for your approval',
      'BUTTON:New context on Fazenda',
    ]);
  });

  test('[CONT1-BUS-U18] while the focus goes to another machine, the tab highlighted has no sign and the others have theirs; the name of the machine it goes to has none, the one of the other has its own', async () => {
    mainAnswering({ 'remotes:projects': ok({ projects: [blog], invalid: [] }) });
    const { container } = render(
      <Arriving
        entry={{ kind: 'context', key: blog.path }}
        machineMarkOf={machineMarkOf}
        markOn={markOn}
      />,
    );
    const view = within(container);
    await waitFor(() => expect(view.getAllByTitle('Blog')).toHaveLength(2));
    expect(tabsOf(view)).toStrictEqual([
      'Personal:0:null',
      'BlogFinished, unread:1:null',
      ':0:null',
      'PersonalWaiting for your answer:1:null',
      'Blog:0:page',
      ':0:null',
    ]);
    expect(labelsOf(view)).toStrictEqual([['Connected', 'Finished, unread'], ['Connected']]);
  });

  test('[CONT1-BUS-U19] a machine with no connection shows no sign, neither on its tabs nor next to its name', async () => {
    mainAnswering({
      'projects:list': ok({ projects: [], invalid: [] }),
      'remotes:projects': ok({ projects: [], invalid: [] }),
    });
    const { container } = render(
      <Fleeted list={[here, cloud]} machineMarkOf={machineMarkOf} markOn={markOn} />,
    );
    const view = within(container);
    await view.findByRole('button', { name: 'New context on Nuvem' });
    await waitFor(() => expect(view.getAllByTitle('Personal')).toHaveLength(2));
    expect(tabsOf(view)).toStrictEqual([
      'Personal:0:page',
      ':0:null',
      'Personal:0:null',
      ':0:null',
    ]);
    expect(labelsOf(view)).toStrictEqual([['Connected'], ['No answer']]);
  });

  test('[CONT1-BUS-U20] the label of a machine has the same parts and classes with or without the sign of the machine, in focus or not: its width does not depend on the sign', async () => {
    mainAnswering({
      'projects:list': ok({ projects: [], invalid: [] }),
      'remotes:projects': ok({ projects: [], invalid: [] }),
    });
    const { container, rerender } = render(<Fleeted list={[here, farm]} />);
    const view = within(container);
    await waitFor(() => expect(view.getAllByTitle('Personal')).toHaveLength(2));
    const bare = partsOfLabels(view);
    expect(labelsOf(view)).toStrictEqual([['Connected'], ['Connected']]);
    rerender(<Fleeted list={[here, farm]} machineMarkOf={machineMarkOf} />);
    expect(labelsOf(view)).toStrictEqual([['Connected'], ['Connected', 'Waiting for your answer']]);
    expect(partsOfLabels(view)).toStrictEqual(bare);
    expect(bare).toStrictEqual([
      [
        'flex h-7 shrink-0 items-center gap-1.5 px-1 text-xs text-muted',
        'svg:size-2 shrink-0 fill-current text-positive',
        'span:flex size-5 shrink-0 items-center justify-center',
        'span:max-w-24 truncate',
      ],
      [
        'flex h-7 shrink-0 items-center gap-1.5 px-1 text-xs text-faint',
        'span:mr-1.5 h-4 w-px bg-line-strong',
        'svg:size-2 shrink-0 fill-current text-positive',
        'span:flex size-5 shrink-0 items-center justify-center',
        'span:max-w-24 truncate',
      ],
    ]);
  });
});
