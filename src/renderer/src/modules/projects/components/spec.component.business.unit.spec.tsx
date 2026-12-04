import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { SpecComponent } from './spec.component';

const FIRST = { version: 1, at: '2026-12-03T10:00:00.000Z', chat: 'deneb', agent: 'deneb' };
const SECOND = { ...FIRST, version: 2, at: '2026-12-03T11:00:00.000Z', note: 'sem o filtro' };
const PATH = '/home/ana/.verbo-ade/chats/polaris/spec.md';
const versions = [FIRST, SECOND];

/** A spec de cada pedido (pela entrada inteira): a atual e a primeira versão. */
const ANSWERS: Record<string, unknown> = {
  [JSON.stringify({ id: 'deneb' })]: ok({
    root: 'polaris',
    path: PATH,
    version: 2,
    text: '# Spec 2',
    versions,
  }),
  [JSON.stringify({ id: 'deneb', version: 1 })]: ok({
    root: 'polaris',
    path: PATH,
    version: 1,
    text: '# Spec 1',
    versions,
  }),
};

/** Como a data aparece na interface em inglês. */
const when = (at: string) =>
  new Intl.DateTimeFormat('en', { dateStyle: 'short', timeStyle: 'short' }).format(Date.parse(at));

describe('SpecComponent', () => {
  test('[SPEC-BUS-U01] the current version beside the content, with who wrote it, what changed and where the agents read it; a tab opens an earlier one', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, (_channel, input) =>
      Promise.resolve(ANSWERS[JSON.stringify(input)]),
    );
    const hidden: string[] = [];
    const { container, unmount } = render(
      <SpecComponent chat="deneb" onHide={() => hidden.push('spec')} />,
    );
    const view = within(container);
    expect((await view.findByRole('heading', { name: 'Spec 2' })).tagName).toBe('H1');
    expect(view.getByRole('region', { name: 'Spec · version 2' }).tagName).toBe('SECTION');
    expect(view.getByRole('button', { name: 'v2' }).getAttribute('aria-current')).toBe('page');
    expect(view.getByText(PATH).textContent).toBe(PATH);
    expect(view.getByText(/^Version 2 · /).textContent).toBe(
      `Version 2 · ${when(SECOND.at)} · deneb · sem o filtro`,
    );
    fireEvent.click(view.getByRole('button', { name: 'v1' }));
    expect((await view.findByRole('heading', { name: 'Spec 1' })).tagName).toBe('H1');
    expect(view.getByText(/^Version 1 · /).textContent).toBe(
      `Version 1 · ${when(FIRST.at)} · deneb`,
    );
    fireEvent.click(view.getByRole('button', { name: 'Hide the terminal' }));
    expect(hidden).toStrictEqual(['spec']);
    unmount();
  });

  test('[SPEC-BUS-U02] says why the spec did not come', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () =>
      Promise.resolve(fail({ code: 'invalid-spec', message: 'linha 3: não é JSON.' })),
    );
    const { container, unmount } = render(<SpecComponent chat="deneb" onHide={() => {}} />);
    const view = within(container);
    await waitFor(() =>
      expect(view.getByText(/^Could not read the spec/).textContent).toBe(
        'Could not read the spec: linha 3: não é JSON.',
      ),
    );
    expect(view.getByRole('region', { name: 'Spec' }).tagName).toBe('SECTION');
    unmount();
  });
});
