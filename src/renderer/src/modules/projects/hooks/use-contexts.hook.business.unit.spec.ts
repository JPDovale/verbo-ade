import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Project } from '../../../../../shared/schemas/project.schema';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { useContexts } from './use-contexts.hook';
import { useOpened } from './use-opened.hook';
import { useSandboxes } from './use-sandboxes.hook';

const shop: Project = { path: '/home/ana/loja', name: 'Loja', person: 'ana' };
const blog: Project = { path: '/home/ana/blog', name: 'Blog', person: null };
const api: Project = { path: '/repos/api', name: 'api', person: 'ana', primary: shop.path };

/** Um sandbox da pasta dada, na pasta dele. */
function sandboxOf(id: string, project: string): Sandbox {
  return {
    id,
    kind: 'sandbox',
    project,
    name: id,
    path: `/home/ana/.verbo-ade/sandboxes/${id}`,
    from: 'main',
    branch: `sandbox/${id}`,
    ports: {},
    status: 'stopped',
    url: null,
    error: null,
  };
}

/** Nunca responde: a lista fica carregando. */
const pending = new Promise(() => {});

/** A ponte de verdade, com o servidor respondendo por canal (as pastas, pela raiz pedida). */
function mainAnswering(answers: Record<string, unknown>, folders: Record<string, unknown>): void {
  window.verbo = bridgeOf(verboContracts, (channel, input) =>
    Promise.resolve({ ...answers, 'projects:folders': folders[JSON.stringify(input)] }[channel]),
  );
}

const READ = {
  'projects:list': ok({ projects: [shop, api, blog], invalid: [] }),
  'sandboxes:list': ok({
    sandboxes: [sandboxOf('login', shop.path), sandboxOf('rotas', '/repos/api')],
  }),
};

const FOLDERS = {
  [JSON.stringify({ path: shop.path })]: ok({
    folders: [
      { remote: 'git@x:api', name: 'api', path: '/repos/api' },
      { remote: 'git@x:web', name: 'web', path: null },
    ],
    primary: null,
  }),
  [JSON.stringify({ path: blog.path })]: ok({ folders: [], primary: null }),
};

/** Os contextos, com os projetos e os sandboxes de verdade. */
function contexts() {
  return renderHook(() => useContexts({ opened: useOpened(), sandboxes: useSandboxes() }));
}

describe('useContexts', () => {
  test('[USECON-BUS-U01] the personal context first, then each open project that is not a folder of another', async () => {
    mainAnswering(READ, FOLDERS);
    const { result } = contexts();
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.list).toStrictEqual([
      { key: '', project: undefined },
      { key: shop.path, project: shop },
      { key: blog.path, project: blog },
    ]);
    expect(result.current.failing).toStrictEqual([]);
  });

  test('[USECON-BUS-U02] the owner of each folder, with everything read: the personal one, the root, a folder of the context, the sandboxes of both, a project that is a folder of another, and none', async () => {
    mainAnswering(READ, FOLDERS);
    const { result } = contexts();
    await waitFor(() =>
      expect(result.current.ownerOf('/home/ana/.verbo-ade/sandboxes/rotas')).toBe(shop.path),
    );
    const { ownerOf } = result.current;
    expect(ownerOf()).toBe('');
    expect(ownerOf(shop.path)).toBe(shop.path);
    expect(ownerOf(blog.path)).toBe(blog.path);
    expect(ownerOf('/home/ana/.verbo-ade/sandboxes/login')).toBe(shop.path);
    expect(ownerOf('/repos/api')).toBe(shop.path);
    expect(ownerOf('/home/ana/outro')).toBe(null);
  });

  test('[USECON-BUS-U03] the primary of an open folder is its owner even before the sandboxes come', async () => {
    mainAnswering({ ...READ, 'sandboxes:list': pending }, FOLDERS);
    const { result } = contexts();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.ownerOf('/repos/api')).toBe(shop.path);
    expect(result.current.ownerOf('/home/ana/.verbo-ade/sandboxes/login')).toBe(undefined);
  });

  test('[USECON-BUS-U04] while the projects load, or if they failed, only no folder is known (the personal one)', async () => {
    mainAnswering({ ...READ, 'projects:list': pending }, FOLDERS);
    const loading = contexts();
    expect(loading.result.current.ownerOf()).toBe('');
    expect(loading.result.current.ownerOf(shop.path)).toBe(undefined);
    expect(loading.result.current.list).toStrictEqual([{ key: '', project: undefined }]);
    loading.unmount();
    mainAnswering(
      { ...READ, 'projects:list': fail({ code: 'io-failed', message: 'sem disco' }) },
      FOLDERS,
    );
    const failed = contexts();
    await waitFor(() => expect(failed.result.current.ownerOf()).toBe(''));
    expect(failed.result.current.ownerOf(shop.path)).toBe(undefined);
    expect(failed.result.current.loading).toBe(true);
  });

  test('[USECON-BUS-U05] sandboxes that failed, or folders of a context loading or that failed, make an unknown folder unknown, not of none', async () => {
    mainAnswering(
      { ...READ, 'sandboxes:list': fail({ code: 'io-failed', message: 'sem docker' }) },
      FOLDERS,
    );
    const sandboxes = contexts();
    await waitFor(() => expect(sandboxes.result.current.loading).toBe(false));
    expect(sandboxes.result.current.ownerOf('/home/ana/outro')).toBe(undefined);
    sandboxes.unmount();
    mainAnswering(READ, { ...FOLDERS, [JSON.stringify({ path: blog.path })]: pending });
    const loading = contexts();
    await waitFor(() => expect(loading.result.current.ownerOf('/repos/api')).toBe(shop.path));
    expect(loading.result.current.ownerOf('/home/ana/outro')).toBe(undefined);
    expect(loading.result.current.ownerOf(shop.path)).toBe(shop.path);
    loading.unmount();
    mainAnswering(READ, {
      ...FOLDERS,
      [JSON.stringify({ path: blog.path })]: fail({ code: 'io-failed', message: 'sem yaml' }),
    });
    const failed = contexts();
    await waitFor(() =>
      expect(failed.result.current.ownerOf('/home/ana/.verbo-ade/sandboxes/login')).toBe(shop.path),
    );
    expect(failed.result.current.ownerOf('/home/ana/outro')).toBe(undefined);
  });

  test('[USECON-BUS-U06] a project that did not describe this time is neither a context nor closed: its path, its sandboxes and any folder out of the others are unknown', async () => {
    mainAnswering(
      {
        ...READ,
        'projects:list': ok({
          projects: [shop, api],
          invalid: [{ scope: 'project', path: blog.path, message: 'Não é um repositório.' }],
        }),
        'sandboxes:list': ok({
          sandboxes: [sandboxOf('login', shop.path), sandboxOf('post', blog.path)],
        }),
      },
      FOLDERS,
    );
    const { result } = contexts();
    await waitFor(() => expect(result.current.ownerOf('/repos/api')).toBe(shop.path));
    expect(result.current.list).toStrictEqual([
      { key: '', project: undefined },
      { key: shop.path, project: shop },
    ]);
    expect(result.current.failing).toStrictEqual([blog.path]);
    expect(result.current.ownerOf(blog.path)).toBe(undefined);
    expect(result.current.ownerOf('/home/ana/.verbo-ade/sandboxes/post')).toBe(undefined);
    expect(result.current.ownerOf('/home/ana/outro')).toBe(undefined);
    expect(result.current.ownerOf('/home/ana/.verbo-ade/sandboxes/login')).toBe(shop.path);
  });
});
