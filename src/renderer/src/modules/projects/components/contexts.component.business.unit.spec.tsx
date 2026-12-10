import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { useContexts } from '../hooks/use-contexts.hook';
import { usePlace } from '../hooks/use-place.hook';
import { ContextsComponent } from './contexts.component';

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
});
