import { act, fireEvent, render, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Project } from '../../../../../shared/schemas/project.schema';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { NavGroup } from '../../../design-system/primitives/nav-group.primitive';
import { PlaceComponent, type PlaceGroup } from './place.component';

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

/** O grupo de um espaço como a seção o desenha. */
function Group({ group, children }: { readonly group: PlaceGroup; readonly children?: ReactNode }) {
  return <NavGroup {...group.header}>{children}</NavGroup>;
}

/** A lista de verdade com, em cada grupo, os nomes dos sandboxes dele. */
function Harness({
  onClose,
  onSettings,
}: {
  readonly onClose?: (root: string, sandboxes: readonly Sandbox[]) => void;
  readonly onSettings?: (root: string) => void;
}) {
  return (
    <PlaceComponent
      onClose={onClose}
      onSettings={onSettings}
      renderTop={(openProject) => (
        <button onClick={openProject} type="button">
          Open project
        </button>
      )}
    >
      {(group) => (
        <Group group={group}>
          {group.sandboxes.map((sandbox) => (
            <span key={sandbox.id}>{sandbox.name}</span>
          ))}
        </Group>
      )}
    </PlaceComponent>
  );
}

/** O grupo de um nome: o botão dele e o que vem embaixo. */
function groupOf(view: ReturnType<typeof within>, name: string) {
  const section = view.getByText(name).closest('section');
  return within(section ?? document.body);
}

/** Cada grupo só com o cabeçalho. */
function groups(group: PlaceGroup) {
  return <Group group={group} />;
}

/** Quantos esboços (os blocos que pulsam enquanto algo chega) há na barra. */
function sketches(container: HTMLElement): number {
  return container.querySelectorAll('.motion-safe\\:animate-pulse').length;
}

describe('PlaceComponent', () => {
  test('[PJPLCC-BUS-U01] a group for the personal folder and one for each open project, all in sight, with who the person is in each', async () => {
    mainAnswering({ 'projects:list': ok({ projects: [shop, blog], invalid: [] }) });
    const { container, unmount } = render(
      <PlaceComponent>
        {(group) => (
          <Group group={group}>
            <span>[{group.root ?? '~'}]</span>
          </Group>
        )}
      </PlaceComponent>,
    );
    const view = within(container);
    await view.findByText('Loja');
    expect(container.textContent).toBe(
      'Personal– ~/.verbo-ade[~]Loja– ana[/home/ana/loja]Blog– no git user.name[/home/ana/blog]',
    );
    fireEvent.click(view.getByRole('button', { name: 'Loja – ana' }));
    expect(view.getByRole('button', { name: 'Loja – ana' }).getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(container.textContent).toBe(
      'Personal– ~/.verbo-ade[~]Loja– anaBlog– no git user.name[/home/ana/blog]',
    );
    unmount();
  });

  test('[PJPLCC-BUS-U02] opening a project asks the system for a folder and the project gets its group; a refusal shows why', async () => {
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [], invalid: [] }),
      'window:folder': ok({ path: '/tmp' }),
      'projects:add': fail({
        code: 'not-a-repository',
        message: '/tmp não está num repositório git.',
      }),
    };
    const calls = mainAnswering(answers);
    const { container, unmount } = render(<Harness />);
    const view = within(container);
    const openProject = (): void => {
      fireEvent.click(view.getByRole('button', { name: 'Open project' }));
    };
    openProject();
    expect(await view.findByText('/tmp não está num repositório git.')).toBeInstanceOf(HTMLElement);
    expect(view.queryByRole('textbox')).toBe(null);
    answers['window:folder'] = ok({ path: shop.path });
    answers['projects:add'] = ok(shop);
    answers['projects:list'] = ok({ projects: [shop], invalid: [] });
    openProject();
    expect(await view.findByText('Loja')).toBeInstanceOf(HTMLElement);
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
    unmount();
  });

  test('[PJPLCC-BUS-U03] closing a project, from its right-click menu, takes its group off the list and says which one left, with its sandboxes', async () => {
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [shop], invalid: [] }),
      'sandboxes:list': ok({ sandboxes: [login, draft] }),
      'projects:remove': ok({ path: shop.path }),
    };
    const calls = mainAnswering(answers);
    const onClose = vi.fn();
    const { container, unmount } = render(
      <PlaceComponent onClose={onClose}>
        {(group) => (
          <Group group={group}>
            <span>{group.sandboxes.map((sandbox) => sandbox.name)}</span>
          </Group>
        )}
      </PlaceComponent>,
    );
    const view = within(container);
    await view.findByText('Login');
    answers['projects:list'] = ok({ projects: [], invalid: [] });
    fireEvent.contextMenu(view.getByRole('button', { name: 'Loja – ana' }));
    fireEvent.click(view.getByRole('menuitem', { name: 'Close Loja' }));
    await waitFor(() => expect(view.queryByText('Loja')).toBe(null));
    expect(onClose.mock.calls).toStrictEqual([[shop.path, [login]]]);
    expect(withoutSandboxes(calls).map((call) => call.channel)).toStrictEqual([
      'projects:list',
      'projects:remove',
      'projects:list',
    ]);
    unmount();
  });

  test('[PJPLCC-BUS-U04] a list that does not come says so', async () => {
    mainAnswering({ 'projects:list': fail({ code: 'invalid-projects', message: 'x' }) });
    const { container, unmount } = render(<PlaceComponent>{() => null}</PlaceComponent>);
    expect(await within(container).findByText('Could not read the projects.')).toBeInstanceOf(
      HTMLElement,
    );
    unmount();
  });

  test('[PJPLCC-BUS-U05] each project group receives only its own sandboxes', async () => {
    const calls = mainAnswering(listed);
    const { container, unmount } = render(<Harness />);
    const view = within(container);
    await view.findByText('Login');
    expect(view.getByText('Loja').closest('section')?.textContent).toBe('Loja– anaLogin');
    expect(groupOf(view, 'Loja').queryByText('Rascunho')).toBe(null);
    expect(groupOf(view, 'Blog').getByText('Rascunho')).toBeInstanceOf(HTMLElement);
    expect(withoutSandboxes(calls).map((call) => call.input)).toStrictEqual([{}]);
    expect(view.queryByRole('menu')).toBe(null);
    unmount();
  });

  test('[PJPLCC-BUS-U10] the right-click on a project shows its folder and its settings, which open for its root; the personal folder has no menu', async () => {
    mainAnswering(listed);
    const onSettings = vi.fn();
    const { container, unmount } = render(<Harness onSettings={onSettings} />);
    const view = within(container);
    await view.findByText('Login');
    fireEvent.contextMenu(view.getByRole('button', { name: 'Personal – ~/.verbo-ade' }));
    expect(view.queryByRole('menu')).toBe(null);
    fireEvent.contextMenu(view.getByRole('button', { name: 'Loja – ana' }));
    expect(view.getByRole('menu', { name: 'Loja' }).textContent).toBe(
      'Loja/home/ana/lojaProject settingsClose Loja',
    );
    fireEvent.click(view.getByRole('menuitem', { name: 'Project settings' }));
    expect(onSettings.mock.calls).toStrictEqual([[shop.path]]);
    unmount();
  });

  test('[PJPLCC-BUS-U08] each group carries its root and only its own sandboxes', async () => {
    const calls = mainAnswering(listed);
    const { container, unmount } = render(
      <PlaceComponent>
        {(group) => (
          <Group group={group}>
            <span>{`[${group.root ?? '~'} ${group.sandboxes.length}]`}</span>
          </Group>
        )}
      </PlaceComponent>,
    );
    await within(container).findByText(`[${blog.path} 1]`);
    expect(container.textContent).toBe(
      `Personal– ~/.verbo-ade[~ 0]Loja– ana[${shop.path} 1]Blog– no git user.name[${blog.path} 1]`,
    );
    expect(withoutSandboxes(calls).map((call) => call.channel)).toStrictEqual(['projects:list']);
    unmount();
  });
  test('[PJPLCC-BUS-U11] while the projects have not come, the spaces are a sketch, and then every group shows up at once', async () => {
    const projects = Promise.withResolvers<unknown>();
    const answers: Record<string, Promise<unknown>> = {
      'projects:list': projects.promise,
      'sandboxes:list': Promise.resolve(ok({ sandboxes: [] })),
    };
    window.verbo = bridgeOf(verboContracts, (channel) => answers[channel] ?? Promise.resolve());
    const { container, unmount } = render(<Harness />);
    await act(() => Promise.resolve());
    expect(container.textContent).toBe('Open project');
    expect(sketches(container)).toBe(2);
    await act(() => projects.resolve(ok({ projects: [shop], invalid: [] })));
    expect(container.textContent).toBe('Open projectPersonal– ~/.verbo-adeLoja– ana');
    expect(sketches(container)).toBe(0);
    unmount();
  });

  test('[PJPLCC-BUS-U12] while the caller still waits for what goes inside the groups, the sketch stays', async () => {
    mainAnswering({ 'projects:list': ok({ projects: [shop], invalid: [] }) });
    const { container, rerender, unmount } = render(
      <PlaceComponent loading>{groups}</PlaceComponent>,
    );
    await act(() => Promise.resolve());
    expect(container.textContent).toBe('');
    expect(sketches(container)).toBe(2);
    rerender(<PlaceComponent loading={false}>{groups}</PlaceComponent>);
    expect(container.textContent).toBe('Personal– ~/.verbo-adeLoja– ana');
    unmount();
  });
});
