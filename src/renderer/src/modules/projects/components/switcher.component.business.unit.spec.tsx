import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Project } from '../../../../../shared/schemas/project.schema';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { usePlace } from '../hooks/use-place.hook';
import { SwitcherComponent } from './switcher.component';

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
    return Promise.resolve(
      {
        'sandboxes:list': ok({ sandboxes: [login] }),
        'projects:folders': ok({ folders: [], primary: null }),
        ...answers,
      }[channel],
    );
  });
  return channels;
}

/** O seletor com o lugar de verdade, e embaixo o que a barra mostraria. */
function Harness() {
  const place = usePlace();
  return (
    <>
      <SwitcherComponent place={place} />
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

describe('SwitcherComponent', () => {
  test('[PJSWTC-BUS-U01] shows the chosen context and lists opening a new context on top, then the personal folder and every open context, with no heading', async () => {
    mainAnswering({ 'projects:list': ok({ projects: [shop, blog], invalid: [] }) });
    const { container } = render(<Harness />);
    const view = within(container);
    const button = await view.findByRole('button', { name: 'Context' });
    expect(button.textContent).toBe('Personal');
    fireEvent.click(button);
    expect(rowsOf(container)).toStrictEqual([
      'New context:null',
      'Personal~/.verbo-ade:true',
      'Lojaana:false',
      'Blogno git user.name:false',
    ]);
    expect(container.querySelector('.absolute')?.textContent).toBe(
      'New contextPersonal~/.verbo-adeLojaanaBlogno git user.name',
    );
    fireEvent.click(view.getByText('Blog'));
    expect(view.getByRole('button', { name: 'Context' }).textContent).toBe('Blog');
    expect(container.querySelector('output')?.textContent).toBe('Blog');
  });

  test('[PJSWTC-BUS-U02] a chosen project offers no settings nor closing in the list', async () => {
    mainAnswering({ 'projects:list': ok({ projects: [shop], invalid: [] }) });
    const { container } = render(<Harness />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Context' }));
    fireEvent.click(view.getByText('Loja'));
    fireEvent.click(view.getByRole('button', { name: 'Context' }));
    expect(rowsOf(container)).toStrictEqual([
      'New context:null',
      'Personal~/.verbo-ade:false',
      'Lojaana:true',
    ]);
  });

  test('[PJSWTC-BUS-U03] a new context asks the system for a folder and chooses the project that opened', async () => {
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [], invalid: [] }),
      'window:folder': ok({ path: shop.path }),
      'projects:add': ok(shop),
    };
    mainAnswering(answers);
    const { container } = render(<Harness />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Context' }));
    answers['projects:list'] = ok({ projects: [shop], invalid: [] });
    fireEvent.click(view.getByRole('button', { name: 'New context' }));
    await waitFor(() => expect(container.querySelector('output')?.textContent).toBe('Loja'));
    expect(view.getByRole('button', { name: 'Context' }).textContent).toBe('Loja');
  });

  test('[PJSWTC-BUS-U04] while the projects have not come, it shows nothing', () => {
    localStorage.clear();
    window.verbo = bridgeOf(verboContracts, () => new Promise(() => {}));
    const { container } = render(<Harness />);
    expect(within(container).queryByRole('button')).toBe(null);
  });

  test('[PJSWTC-BUS-U05] an open project that is a folder of another context is not a context of its own in the list', async () => {
    const api = { path: '/repos/api', name: 'api', person: 'ana', primary: shop.path };
    mainAnswering({ 'projects:list': ok({ projects: [shop, api], invalid: [] }) });
    const { container } = render(<Harness />);
    fireEvent.click(await within(container).findByRole('button', { name: 'Context' }));
    expect(rowsOf(container)).toStrictEqual([
      'New context:null',
      'Personal~/.verbo-ade:true',
      'Lojaana:false',
    ]);
  });
});
