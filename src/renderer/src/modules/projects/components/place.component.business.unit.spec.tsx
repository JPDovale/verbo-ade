import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { PlaceComponent } from './place.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const shop: Project = { path: '/home/ana/loja', name: 'Loja', person: 'ana' };
const blog: Project = { path: '/home/ana/blog', name: 'Blog', person: null };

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
      calls.filter((call) => call.channel !== 'projects:list').map((call) => call.input),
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
    expect(calls.map((call) => call.channel)).toStrictEqual([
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
});
