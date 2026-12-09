import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { usePlaces } from './use-places.hook';

const shop = '/home/ana/loja';
const login: Sandbox = {
  id: 'login',
  kind: 'sandbox',
  project: shop,
  name: 'login',
  path: '/home/ana/.verbo-ade/sandboxes/login',
  from: 'main',
  branch: 'sandbox/login',
  ports: {},
  status: 'running',
  url: null,
  error: null,
};
const draft: Sandbox = {
  ...login,
  id: 'rascunho',
  name: 'rascunho',
  path: '/home/ana/.verbo-ade/sandboxes/rascunho',
  branch: null,
};
const other: Sandbox = { ...login, id: 'outro', project: '/home/ana/blog', path: '/home/ana/x' };

describe('usePlaces', () => {
  test('[PJPLCS-BUS-U01] the code comes from the project or from a copy of one of its sandboxes, each named (by the branch, else the name)', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () =>
      Promise.resolve(ok({ sandboxes: [login, draft, other], limits: {} })),
    );
    const { result } = renderHook(() => usePlaces(shop));
    await waitFor(() => expect(result.current.paths).toStrictEqual([shop, login.path, draft.path]));
    expect(
      [shop, login.path, draft.path, '/home/ana/pastas/solta/'].map(result.current.nameOf),
    ).toStrictEqual(['the project', 'sandbox sandbox/login', 'sandbox rascunho', 'solta']);
  });
});
