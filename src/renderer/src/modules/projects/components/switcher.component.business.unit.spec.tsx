import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Project } from '../../../../../shared/schemas/project.schema';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { usePlace } from '../hooks/use-place.hook';
import { SwitcherComponent, type SwitcherProps } from './switcher.component';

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

/** A ponte de verdade, com os projetos dados (mudáveis), um sandbox na loja, anotando os canais. */
function mainAnswering(answers: Record<string, unknown>): string[] {
  localStorage.clear();
  document.documentElement.lang = 'en';
  const channels: string[] = [];
  window.verbo = bridgeOf(verboContracts, (channel) => {
    channels.push(channel);
    return Promise.resolve({ 'sandboxes:list': ok({ sandboxes: [login] }), ...answers }[channel]);
  });
  return channels;
}

/** O seletor com o lugar de verdade, e embaixo o que a barra mostraria. */
function Harness(props: Omit<SwitcherProps, 'place'>) {
  const place = usePlace();
  return (
    <>
      <SwitcherComponent {...props} place={place} />
      <output>{place.current?.name ?? '~'}</output>
    </>
  );
}

/** As linhas da lista aberta: o texto e se está marcada (as ações não se marcam). */
function rowsOf(container: HTMLElement): string[] {
  return Array.from(
    container.querySelectorAll('.absolute button'),
    (row) => `${row.textContent}:${String(row.getAttribute('aria-pressed'))}`,
  );
}

const NOTHING = (): void => undefined;

describe('SwitcherComponent', () => {
  test('[PJSWTC-BUS-U01] shows the chosen place and lists the personal folder and every open project, with opening another at the foot', async () => {
    mainAnswering({ 'projects:list': ok({ projects: [shop, blog], invalid: [] }) });
    const { container } = render(<Harness onClose={NOTHING} onSettings={NOTHING} />);
    const view = within(container);
    const button = await view.findByRole('button', { name: 'Project' });
    expect(button.textContent).toBe('Personal');
    fireEvent.click(button);
    expect(
      view.getByText('The sidebar and the activity bar show only what belongs to it.'),
    ).toBeInstanceOf(HTMLElement);
    expect(rowsOf(container)).toStrictEqual([
      'Personal~/.verbo-ade:true',
      'Lojaana:false',
      'Blogno git user.name:false',
      'Open project:null',
    ]);
    fireEvent.click(view.getByText('Blog'));
    expect(view.getByRole('button', { name: 'Project' }).textContent).toBe('Blog');
    expect(container.querySelector('output')?.textContent).toBe('Blog');
  });

  test('[PJSWTC-BUS-U02] with a project chosen, the foot also opens its settings and closes it, taking its windows off and going back to the personal folder', async () => {
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [shop], invalid: [] }),
      'projects:remove': ok({ path: shop.path }),
    };
    const channels = mainAnswering(answers);
    const onSettings = vi.fn();
    const onClose = vi.fn();
    const { container } = render(<Harness onClose={onClose} onSettings={onSettings} />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Project' }));
    fireEvent.click(view.getByText('Loja'));
    fireEvent.click(view.getByRole('button', { name: 'Project' }));
    expect(rowsOf(container).slice(-3)).toStrictEqual([
      'Open project:null',
      'Project settings:null',
      'Close Loja:null',
    ]);
    fireEvent.click(view.getByRole('button', { name: 'Project settings' }));
    expect(onSettings.mock.calls).toStrictEqual([[shop.path]]);
    expect(rowsOf(container)).toStrictEqual([]);
    answers['projects:list'] = ok({ projects: [], invalid: [] });
    fireEvent.click(view.getByRole('button', { name: 'Project' }));
    fireEvent.click(view.getByRole('button', { name: 'Close Loja' }));
    expect(onClose.mock.calls).toStrictEqual([[shop.path, [login]]]);
    expect(container.querySelector('output')?.textContent).toBe('~');
    await waitFor(() =>
      expect(channels.filter((channel) => channel === 'projects:remove')).toStrictEqual([
        'projects:remove',
      ]),
    );
  });

  test('[PJSWTC-BUS-U03] opening a project asks the system for a folder and chooses the project that opened', async () => {
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [], invalid: [] }),
      'window:folder': ok({ path: shop.path }),
      'projects:add': ok(shop),
    };
    mainAnswering(answers);
    const { container } = render(<Harness onClose={NOTHING} onSettings={NOTHING} />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Project' }));
    answers['projects:list'] = ok({ projects: [shop], invalid: [] });
    fireEvent.click(view.getByRole('button', { name: 'Open project' }));
    await waitFor(() => expect(container.querySelector('output')?.textContent).toBe('Loja'));
    expect(view.getByRole('button', { name: 'Project' }).textContent).toBe('Loja');
  });

  test('[PJSWTC-BUS-U04] while the projects have not come, it shows nothing', () => {
    localStorage.clear();
    window.verbo = bridgeOf(verboContracts, () => new Promise(() => {}));
    const { container } = render(<Harness onClose={NOTHING} onSettings={NOTHING} />);
    expect(within(container).queryByRole('button')).toBe(null);
  });
});
