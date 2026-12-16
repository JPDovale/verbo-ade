import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { usePicker } from './use-picker.hook';
import { usePlace } from './use-place.hook';

const shop: Project = { path: '/home/ana/loja', name: 'Loja', person: 'ana' };
const blog: Project = { path: '/home/ana/blog', name: 'Blog', person: null };

/** A ponte de verdade, com os projetos dados (mudáveis), nenhum sandbox e nenhuma outra pasta. */
function mainAnswering(answers: Record<string, unknown>): string[] {
  const channels: string[] = [];
  window.verbo = bridgeOf(verboContracts, (channel) => {
    channels.push(channel);
    return Promise.resolve(
      {
        'sandboxes:list': ok({ sandboxes: [] }),
        'projects:folders': ok({ folders: [], primary: null }),
        ...answers,
      }[channel] ?? ok({}),
    );
  });
  return channels;
}

/** Avisa que o contexto de um projeto foi para outro repositório. */
function move(from: string, to: string): void {
  window.dispatchEvent(new CustomEvent('verbo-ade:context-moved', { detail: { from, to } }));
}

describe('usePlace', () => {
  test('[PJPLCH-BUS-U01] starts on the personal folder; a chosen project is remembered on this device', async () => {
    localStorage.clear();
    mainAnswering({ 'projects:list': ok({ projects: [shop, blog], invalid: [] }) });
    const first = renderHook(() => usePlace());
    expect(first.result.current.loading).toBe(true);
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    expect(first.result.current.current).toBe(undefined);
    act(() => first.result.current.choose(blog.path));
    expect(first.result.current.current).toStrictEqual(blog);
    first.unmount();
    const next = renderHook(() => usePlace());
    await waitFor(() => expect(next.result.current.current).toStrictEqual(blog));
    act(() => next.result.current.choose());
    expect(next.result.current.current).toBe(undefined);
    expect(localStorage.getItem('verbo-ade.place')).toBe('');
  });

  test('[PJPLCH-BUS-U02] a remembered project that is no longer open falls back to the personal folder', async () => {
    localStorage.setItem('verbo-ade.place', '/home/ana/sumiu');
    mainAnswering({ 'projects:list': ok({ projects: [shop], invalid: [] }) });
    const { result } = renderHook(() => usePlace());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.current).toBe(undefined);
  });

  test('[PJPLCH-BUS-U03] an opened project becomes the chosen one; a refused folder keeps the choice and says why', async () => {
    localStorage.clear();
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [], invalid: [] }),
      'window:folder': ok({ path: '/tmp' }),
      'projects:add': fail({ code: 'not-a-repository', message: '/tmp não é um repositório.' }),
    };
    mainAnswering(answers);
    const { result } = renderHook(() => usePlace());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.open('Open project'));
    await waitFor(() => expect(result.current.error).toBe('/tmp não é um repositório.'));
    expect(result.current.current).toBe(undefined);
    answers['window:folder'] = ok({ path: shop.path });
    answers['projects:add'] = ok(shop);
    answers['projects:list'] = ok({ projects: [shop], invalid: [] });
    act(() => result.current.open('Open project'));
    await waitFor(() => expect(result.current.current).toStrictEqual(shop));
    expect(result.current.error).toBe(undefined);
    expect(result.current.group).toStrictEqual({
      root: shop.path,
      sandboxes: [],
      folders: [],
      header: { title: 'Loja', detail: 'ana' },
    });
  });

  test('[PJPLCH-BUS-U04] the chosen project brings the other folders of its context found on this machine', async () => {
    localStorage.setItem('verbo-ade.place', shop.path);
    mainAnswering({
      'projects:list': ok({ projects: [shop], invalid: [] }),
      'projects:folders': ok({
        folders: [
          { remote: 'git@github.com:ana/api.git', name: 'api', path: '/home/ana/api' },
          { remote: 'git@github.com:ana/web.git', name: 'web', path: null },
        ],
        primary: null,
      }),
    });
    const { result } = renderHook(() => usePlace());
    await waitFor(() =>
      expect(result.current.group.folders).toStrictEqual([
        { name: 'api', path: '/home/ana/api', sandboxes: [] },
      ]),
    );
  });

  test('[PJPLCH-BUS-U05] when the context of the chosen project moves to another repository, the list is read again and the place goes with it; a move from another project changes nothing', async () => {
    localStorage.setItem('verbo-ade.place', shop.path);
    const api: Project = { path: '/home/ana/api', name: 'Loja', person: 'ana' };
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [shop, blog], invalid: [] }),
    };
    mainAnswering(answers);
    const { result } = renderHook(() => usePlace());
    await waitFor(() => expect(result.current.current).toStrictEqual(shop));
    act(() => move(blog.path, '/home/ana/outro'));
    expect(result.current.current).toStrictEqual(shop);
    answers['projects:list'] = ok({ projects: [api, blog], invalid: [] });
    act(() => move(shop.path, api.path));
    await waitFor(() => expect(result.current.current).toStrictEqual(api));
    expect(localStorage.getItem('verbo-ade.place')).toBe(api.path);
  });

  test('[PJPLCH-BUS-U06] a new folder joins the context of the chosen project, and a refusal says why', async () => {
    localStorage.setItem('verbo-ade.place', shop.path);
    const refused = { code: 'no-origin', message: 'O repositório não tem origin.' };
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [shop], invalid: [] }),
      'window:folder': ok({ path: '/home/ana/api' }),
      'projects:attach': fail(refused),
    };
    const channels = mainAnswering(answers);
    const { result } = renderHook(() => usePlace());
    await waitFor(() => expect(result.current.current).toStrictEqual(shop));
    act(() => result.current.attach('New folder'));
    await waitFor(() => expect(result.current.error).toBe('O repositório não tem origin.'));
    answers['projects:attach'] = ok({ folders: [], primary: null });
    act(() => result.current.attach('New folder'));
    await waitFor(() => expect(result.current.error).toBe(undefined));
    expect(channels.filter((channel) => channel === 'projects:attach').length).toBe(2);
  });

  test('[PJPLCH-BUS-U07] a project chosen that is a folder of another context gives way to its primary, which is remembered', async () => {
    localStorage.clear();
    const api: Project = { path: '/home/ana/api', name: 'api', person: 'ana' };
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [shop], invalid: [] }),
      'window:folder': ok({ path: api.path }),
      'projects:add': ok(api),
    };
    mainAnswering(answers);
    const { result } = renderHook(() => usePlace());
    await waitFor(() => expect(result.current.loading).toBe(false));
    answers['projects:list'] = ok({
      projects: [shop, { ...api, primary: shop.path }],
      invalid: [],
    });
    act(() => result.current.open('Open project'));
    await waitFor(() => expect(result.current.current).toStrictEqual(shop));
    expect(result.current.key).toBe(shop.path);
    expect(localStorage.getItem('verbo-ade.place')).toBe(shop.path);
    expect(result.current.group.root).toBe(shop.path);
  });

  test('[PJPLCH-BUS-U08] each machine remembers its own chosen context: the local one in the key of always, a remote one in a key with its id, and one never touches the other', async () => {
    localStorage.clear();
    localStorage.setItem('verbo-ade.place', shop.path);
    mainAnswering({ 'projects:list': ok({ projects: [shop, blog], invalid: [] }) });
    const remote = renderHook(() => usePlace({ machine: 'fazenda' }));
    await waitFor(() => expect(remote.result.current.loading).toBe(false));
    expect(remote.result.current.current).toBe(undefined);
    act(() => remote.result.current.choose(blog.path));
    expect(localStorage.getItem('verbo-ade.place:fazenda')).toBe(blog.path);
    expect(localStorage.getItem('verbo-ade.place')).toBe(shop.path);
    remote.unmount();
    const again = renderHook(() => usePlace({ machine: 'fazenda' }));
    await waitFor(() => expect(again.result.current.current).toStrictEqual(blog));
    const local = renderHook(() => usePlace({ machine: 'local' }));
    await waitFor(() => expect(local.result.current.current).toStrictEqual(shop));
    expect(localStorage.getItem('verbo-ade.place:local')).toBe(null);
  });

  test('[PJPLCH-BUS-U09] who arrives by a tab of another machine lands on that context instead of the remembered one, and it becomes the remembered', async () => {
    localStorage.clear();
    localStorage.setItem('verbo-ade.place:fazenda', shop.path);
    mainAnswering({ 'projects:list': ok({ projects: [shop, blog], invalid: [] }) });
    const { result } = renderHook(() =>
      usePlace({ machine: 'fazenda', entry: { kind: 'context', key: blog.path } }),
    );
    expect(result.current.key).toBe(blog.path);
    await waitFor(() => expect(result.current.current).toStrictEqual(blog));
    expect(localStorage.getItem('verbo-ade.place:fazenda')).toBe(blog.path);
    const personal = renderHook(() =>
      usePlace({ machine: 'fazenda', entry: { kind: 'context', key: '' } }),
    );
    await waitFor(() => expect(personal.result.current.loading).toBe(false));
    expect(personal.result.current.current).toBe(undefined);
  });

  test('[PJPLCH-BUS-U10] who arrives by the + of another machine is asked the folder of a new project once, on mounting, in the picker of the app, and the project opened is chosen', async () => {
    localStorage.clear();
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [], invalid: [] }),
      'projects:add': ok(shop),
    };
    const channels = mainAnswering(answers);
    const asked: string[] = [];
    const ask = (title: string): Promise<string | null> => {
      asked.push(title);
      answers['projects:list'] = ok({ projects: [shop], invalid: [] });
      return Promise.resolve(shop.path);
    };
    function Remote({ children }: { readonly children: ReactNode }) {
      const { Provider } = usePicker();
      return createElement(Provider, { value: ask }, children);
    }
    const { result, rerender } = renderHook(
      () => usePlace({ machine: 'fazenda', entry: { kind: 'open' } }),
      { wrapper: Remote },
    );
    await waitFor(() => expect(result.current.current).toStrictEqual(shop));
    rerender();
    expect(asked).toStrictEqual(['New context']);
    expect(channels.filter((channel) => channel === 'window:folder')).toStrictEqual([]);
    expect(channels.filter((channel) => channel === 'projects:add')).toStrictEqual([
      'projects:add',
    ]);
  });
});
