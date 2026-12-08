import { act, fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Project } from '../../../../../shared/schemas/project.schema';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { usePlace, type PlaceGroup } from '../hooks/use-place.hook';
import { PlaceComponent } from './place.component';

/** A ponte de verdade, com o servidor respondendo por canal (sem sandboxes, se não dados). */
function mainAnswering(answers: Record<string, unknown>): void {
  localStorage.clear();
  const fallback: Record<string, unknown> = {
    'sandboxes:list': ok({ sandboxes: [] }),
    'projects:folders': ok({ folders: [], primary: null }),
  };
  window.verbo = bridgeOf(verboContracts, (channel) =>
    Promise.resolve(answers[channel] ?? fallback[channel]),
  );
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
const draft: Sandbox = { ...login, id: 'rascunho', project: blog.path, name: 'Rascunho' };

/** O lugar numa linha: o nome, o detalhe, a raiz e os sandboxes dele. */
function line({ header, root, sandboxes }: PlaceGroup): string {
  const names = sandboxes.map((sandbox) => sandbox.name).join(',');
  return `${header.title}|${header.detail ?? ''}|${root ?? '~'}|${names}`;
}

/** A barra com o lugar de verdade, e um botão que escolhe o projeto dado. */
function Harness({ loading, pick }: { readonly loading?: boolean; readonly pick?: string }) {
  const place = usePlace();
  return (
    <>
      <button onClick={() => place.choose(pick)} type="button">
        pick
      </button>
      <button onClick={() => place.open('Open project')} type="button">
        open
      </button>
      <PlaceComponent loading={loading} place={place}>
        {(group) => <p>{line(group)}</p>}
      </PlaceComponent>
    </>
  );
}

/** Quantos esboços (os blocos que pulsam enquanto algo chega) há na barra. */
function sketches(container: HTMLElement): number {
  return container.querySelectorAll('.motion-safe\\:animate-pulse').length;
}

describe('PlaceComponent', () => {
  test('[PJPLCC-BUS-U01] shows only the chosen place: the personal folder at first, then the chosen project with only its own sandboxes', async () => {
    mainAnswering({
      'projects:list': ok({ projects: [shop, blog], invalid: [] }),
      'sandboxes:list': ok({ sandboxes: [login, draft] }),
    });
    const { container, unmount } = render(<Harness pick={shop.path} />);
    const view = within(container);
    expect((await view.findByText(/^Personal/)).textContent).toBe('Personal|~/.verbo-ade|~|');
    fireEvent.click(view.getByRole('button', { name: 'pick' }));
    expect(view.getByText(/^Loja/).textContent).toBe(`Loja|ana|${shop.path}|Login`);
    expect(view.queryByText(/^Personal/)).toBe(null);
    unmount();
  });

  test('[PJPLCC-BUS-U02] a project that does not open says why above the place', async () => {
    mainAnswering({
      'projects:list': ok({ projects: [], invalid: [] }),
      'window:folder': ok({ path: '/tmp' }),
      'projects:add': fail({
        code: 'not-a-repository',
        message: '/tmp não está num repositório git.',
      }),
    });
    const { container, unmount } = render(<Harness />);
    const view = within(container);
    await view.findByText(/^Personal/);
    fireEvent.click(view.getByRole('button', { name: 'open' }));
    expect((await view.findByText('/tmp não está num repositório git.')).className).toBe(
      'text-xs text-danger',
    );
    unmount();
  });

  test('[PJPLCC-BUS-U04] a list that does not come says so', async () => {
    mainAnswering({ 'projects:list': fail({ code: 'invalid-projects', message: 'x' }) });
    const { container, unmount } = render(<Harness />);
    expect(await within(container).findByText('Could not read the projects.')).toBeInstanceOf(
      HTMLElement,
    );
    unmount();
  });

  test('[PJPLCC-BUS-U11] while the projects have not come, the place is a sketch, and then it shows up at once', async () => {
    localStorage.clear();
    const projects = Promise.withResolvers<unknown>();
    const answers: Record<string, Promise<unknown>> = {
      'projects:list': projects.promise,
      'sandboxes:list': Promise.resolve(ok({ sandboxes: [] })),
    };
    window.verbo = bridgeOf(verboContracts, (channel) => answers[channel] ?? Promise.resolve());
    const { container, unmount } = render(<Harness />);
    await act(() => Promise.resolve());
    expect(container.querySelector('p')).toBe(null);
    expect(sketches(container)).toBe(1);
    await act(() => projects.resolve(ok({ projects: [shop], invalid: [] })));
    expect(container.querySelector('p')?.textContent).toBe('Personal|~/.verbo-ade|~|');
    expect(sketches(container)).toBe(0);
    unmount();
  });

  test('[PJPLCC-BUS-U12] while the caller still waits for what goes inside the place, the sketch stays', async () => {
    mainAnswering({ 'projects:list': ok({ projects: [shop], invalid: [] }) });
    const { container, rerender, unmount } = render(<Harness loading />);
    await act(() => Promise.resolve());
    expect(container.querySelector('p')).toBe(null);
    expect(sketches(container)).toBe(1);
    rerender(<Harness loading={false} />);
    expect(container.querySelector('p')?.textContent).toBe('Personal|~/.verbo-ade|~|');
    unmount();
  });
});
