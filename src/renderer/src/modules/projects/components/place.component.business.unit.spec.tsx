import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Project } from '../../../../../shared/schemas/project.schema';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { PlaceComponent } from './place.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/**
 * A ponte de verdade, com o servidor respondendo por canal e anotando cada chamada. Sem resposta
 * dada para os sandboxes, não há nenhum.
 */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  const fallback: Record<string, unknown> = { 'sandboxes:list': ok({ sandboxes: [] }) };
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel] ?? fallback[channel]);
  });
  return calls;
}

/** As chamadas fora as dos sandboxes (relidos de tempos em tempos). */
function withoutSandboxes(calls: readonly Call[]): Call[] {
  return calls.filter((call) => !call.channel.startsWith('sandboxes:'));
}

const shop: Project = { path: '/home/ana/loja', name: 'Loja', person: 'ana' };
const blog: Project = { path: '/home/ana/blog', name: 'Blog', person: null };
const login: Sandbox = {
  id: 'login',
  kind: 'sandbox',
  project: shop.path,
  name: 'Login',
  path: '/home/ana/.verbo-ade/sandboxes/login',
  from: 'main',
  branch: 'sandbox/login',
  ports: { PORT: 4100 },
  status: 'running',
  url: 'http://localhost:4100',
  error: null,
};
const draft: Sandbox = {
  id: 'rascunho',
  kind: 'sandbox',
  project: blog.path,
  name: 'Rascunho',
  path: '/home/ana/.verbo-ade/sandboxes/rascunho',
  from: 'dev',
  branch: null,
  ports: { PORT: 4200 },
  status: 'stopped',
  url: null,
  error: null,
};
const listed = {
  'projects:list': ok({ projects: [shop, blog], invalid: [] }),
  'sandboxes:list': ok({ sandboxes: [login, draft] }),
  'projects:branches': ok({ branches: ['main', 'dev'], current: 'dev', base: 'main' }),
};

describe('PlaceComponent', () => {
  test('[PJPLCC-BUS-U01] lists the personal folder and the open projects, with who the person is in each', async () => {
    mainAnswering({ 'projects:list': ok({ projects: [shop, blog], invalid: [] }) });
    const onSelect = vi.fn();
    const { container } = render(<PlaceComponent onSelect={onSelect} project={shop.path} />);
    const view = within(container);
    await view.findByText('Loja');
    expect(container.textContent).toBe('WorkspacePersonal~/.verbo-adeLojaanaBlogno git user.name');
    fireEvent.click(view.getByText('Blog'));
    fireEvent.click(view.getByText('Personal'));
    expect(onSelect.mock.calls).toStrictEqual([[blog.path], []]);
  });

  test('[PJPLCC-BUS-U02] the + opens the folder dialog of the system and selects the project; a refusal shows why', async () => {
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [], invalid: [] }),
      'window:folder': ok({ path: '/tmp' }),
      'projects:add': fail({
        code: 'not-a-repository',
        message: '/tmp não está num repositório git.',
      }),
    };
    const calls = mainAnswering(answers);
    const onSelect = vi.fn();
    const { container } = render(<PlaceComponent onSelect={onSelect} project={undefined} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Open project' }));
    expect(await view.findByText('/tmp não está num repositório git.')).toBeInstanceOf(HTMLElement);
    expect(view.queryByRole('textbox')).toBe(null);
    answers['window:folder'] = ok({ path: shop.path });
    answers['projects:add'] = ok(shop);
    answers['projects:list'] = ok({ projects: [shop], invalid: [] });
    fireEvent.click(view.getByRole('button', { name: 'Open project' }));
    await waitFor(() => expect(onSelect.mock.calls).toStrictEqual([[shop.path]]));
    expect(view.queryByText('/tmp não está num repositório git.')).toBe(null);
    expect(
      withoutSandboxes(calls)
        .filter((call) => call.channel !== 'projects:list')
        .map((call) => call.input),
    ).toStrictEqual([
      { title: 'Open project' },
      { path: '/tmp' },
      { title: 'Open project' },
      { path: shop.path },
    ]);
  });

  test('[PJPLCC-BUS-U03] closing the chosen project takes it off the list and goes back to the personal folder', async () => {
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [shop], invalid: [] }),
      'projects:remove': ok({ path: shop.path }),
    };
    const calls = mainAnswering(answers);
    const onSelect = vi.fn();
    const { container } = render(<PlaceComponent onSelect={onSelect} project={shop.path} />);
    const view = within(container);
    await view.findByText('Loja');
    answers['projects:list'] = ok({ projects: [], invalid: [] });
    fireEvent.click(view.getByRole('button', { name: 'Close Loja' }));
    await waitFor(() => expect(view.queryByText('Loja')).toBe(null));
    expect(onSelect.mock.calls).toStrictEqual([[]]);
    expect(withoutSandboxes(calls).map((call) => call.channel)).toStrictEqual([
      'projects:list',
      'projects:remove',
      'projects:list',
    ]);
  });

  test('[PJPLCC-BUS-U04] a list that does not come says so', async () => {
    mainAnswering({ 'projects:list': fail({ code: 'invalid-projects', message: 'x' }) });
    const { container } = render(<PlaceComponent onSelect={vi.fn()} project={undefined} />);
    expect(await within(container).findByText('Could not read the projects.')).toBeInstanceOf(
      HTMLElement,
    );
  });

  test('[PJPLCC-BUS-U05] the chosen project opens below with its base branch and its own sandboxes, each with its branch and state', async () => {
    const calls = mainAnswering(listed);
    const onOpen = vi.fn();
    const { container, unmount } = render(
      <PlaceComponent onOpen={onOpen} onSelect={vi.fn()} project={shop.path} />,
    );
    const view = within(container);
    await view.findByText('Login');
    await waitFor(() =>
      expect(view.getByRole('button', { name: 'Base branch' }).textContent).toBe('main'),
    );
    expect(container.textContent).toBe(
      'WorkspacePersonal~/.verbo-adeLojaana' +
        'Your settingsAll set' +
        'Base branchmainTestsSandboxes' +
        'runningLoginsandbox/login · running' +
        'Blogno git user.name',
    );
    expect(view.queryByText('Rascunho')).toBe(null);
    expect(withoutSandboxes(calls).map((call) => call.input)).toStrictEqual([
      {},
      { path: shop.path },
    ]);
    unmount();
  });

  test('[PJPLCC-BUS-U06] the + of the sandboxes opens the creation window in the project; a sandbox works in its copy, and its terminal opens its window', async () => {
    mainAnswering(listed);
    const onOpen = vi.fn();
    const onSelect = vi.fn();
    const { container, unmount } = render(
      <PlaceComponent onOpen={onOpen} onSelect={onSelect} project={shop.path} />,
    );
    const view = within(container);
    fireEvent.click(await view.findByText('Login'));
    fireEvent.click(view.getByRole('button', { name: 'New sandbox' }));
    fireEvent.click(view.getByRole('button', { name: 'Open Login' }));
    expect(onSelect.mock.calls).toStrictEqual([[login.path]]);
    expect(onOpen.mock.calls).toStrictEqual([
      [{ kind: 'new-sandbox', slug: shop.path }],
      [{ kind: 'sandbox', slug: 'login' }],
    ]);
    unmount();
  });

  test('[PJPLCC-BUS-U09] the Tests item of the chosen project opens the tests window of its root, also while working in one of its sandboxes', async () => {
    mainAnswering(listed);
    const onOpen = vi.fn();
    const { container, unmount } = render(
      <PlaceComponent onOpen={onOpen} onSelect={vi.fn()} project={login.path} />,
    );
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Tests' }));
    expect(onOpen.mock.calls).toStrictEqual([[{ kind: 'tests', slug: shop.path }]]);
    unmount();
  });

  test('[PJPLCC-BUS-U10] Your settings of the chosen project say how many agents wait for an account, and open the window of the root', async () => {
    mainAnswering(listed);
    const onOpen = vi.fn();
    const { container, unmount } = render(
      <PlaceComponent onOpen={onOpen} onSelect={vi.fn()} pending={2} project={login.path} />,
    );
    const view = within(container);
    fireEvent.click(
      await view.findByRole('button', { name: 'Your settings 2 agents wait for an account' }),
    );
    expect(onOpen.mock.calls).toStrictEqual([[{ kind: 'mine', slug: shop.path }]]);
    unmount();
  });

  test('[PJPLCC-BUS-U07] working in a sandbox keeps its project open, the sandbox marked; closing that project goes back to the personal folder', async () => {
    mainAnswering({ ...listed, 'projects:remove': ok({ path: shop.path }) });
    const onSelect = vi.fn();
    const { container, unmount } = render(
      <PlaceComponent onOpen={vi.fn()} onSelect={onSelect} project={login.path} />,
    );
    const view = within(container);
    const sandbox = await view.findByRole('button', {
      name: 'running Login sandbox/login · running',
    });
    expect(sandbox.getAttribute('aria-current')).toBe('page');
    expect(view.getByText('Loja').closest('button')?.getAttribute('aria-current')).toBe(null);
    expect(view.getByText('Personal').closest('button')?.getAttribute('aria-current')).toBe(null);
    expect(view.getByRole('button', { name: 'New sandbox' })).toBeInstanceOf(HTMLButtonElement);
    fireEvent.click(view.getByRole('button', { name: 'Close Loja' }));
    expect(onSelect.mock.calls).toStrictEqual([[]]);
    unmount();
  });

  test('[PJPLCC-BUS-U08] with no one to open the windows, the chosen project shows neither the base nor the sandboxes', async () => {
    const calls = mainAnswering(listed);
    const { container, unmount } = render(
      <PlaceComponent onSelect={vi.fn()} project={shop.path} />,
    );
    await within(container).findByText('Loja');
    expect(container.textContent).toBe('WorkspacePersonal~/.verbo-adeLojaanaBlogno git user.name');
    expect(withoutSandboxes(calls).map((call) => call.channel)).toStrictEqual(['projects:list']);
    unmount();
  });
});
