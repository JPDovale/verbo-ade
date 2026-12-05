import { describe, expect, test } from 'vitest';
import { isNodeZone, ROLE_NAMES, ROLES, zoneOf } from './roles.js';

describe('ROLE_NAMES', () => {
  test('[ROLES-BUS-U01] the roles are the twenty-two known ones, in order', () => {
    expect(ROLE_NAMES).toStrictEqual([
      'kernel',
      'schema',
      'contract',
      'bridge',
      'ipc',
      'config',
      'provider',
      'adapter',
      'mock',
      'repository',
      'port',
      'handler',
      'service',
      'view',
      'component',
      'hook',
      'primitive',
      'pattern',
      'tokens',
      'asset',
      'catalog',
      'reducer',
    ]);
  });

  test('[ROLES-BUS-U02] every role has a rule', () => {
    expect(Object.keys(ROLES)).toStrictEqual([...ROLE_NAMES]);
  });
});

describe('ROLES', () => {
  test('[ROLES-BUS-U03] the shared roles: kernel, contract and bridge', () => {
    expect([ROLES.kernel, ROLES.contract, ROLES.bridge]).toStrictEqual([
      { zone: 'shared', target: true, imports: ['kernel'], anyPackage: false },
      {
        zone: 'shared',
        suffix: '.contract.ts',
        target: false,
        imports: ['schema', 'kernel'],
        anyPackage: false,
      },
      {
        zone: 'shared',
        suffix: '.bridge.ts',
        target: false,
        imports: ['contract', 'schema', 'kernel'],
        anyPackage: false,
      },
    ]);
  });

  test('[ROLES-BUS-U04] the main infrastructure roles: ipc and config', () => {
    expect([ROLES.ipc, ROLES.config]).toStrictEqual([
      { zone: 'main', target: true, imports: ['ipc', 'kernel', 'contract'], anyPackage: false },
      { zone: 'main', target: true, imports: ['kernel'], anyPackage: false },
    ]);
  });

  test('[ROLES-BUS-U05] the integration roles: provider, adapter and mock export one class', () => {
    expect([ROLES.provider, ROLES.adapter, ROLES.mock]).toStrictEqual([
      {
        zone: 'main',
        suffix: '.provider.ts',
        target: false,
        imports: ['kernel', 'schema', 'ipc', 'contract'],
        anyPackage: false,
        exports: { shape: 'class', suffix: 'Provider' },
      },
      {
        zone: 'main',
        suffix: '.adapter.ts',
        target: true,
        imports: ['provider', 'kernel', 'schema', 'ipc', 'config', 'contract'],
        anyPackage: true,
        exports: { shape: 'class', suffix: 'Adapter' },
      },
      {
        zone: 'main',
        suffix: '.mock.ts',
        target: false,
        imports: ['provider', 'kernel', 'schema', 'contract'],
        anyPackage: false,
        exports: { shape: 'class', suffix: 'Mock' },
      },
    ]);
  });

  test('[ROLES-BUS-U06] the module roles: handler and service export one class', () => {
    expect([ROLES.handler, ROLES.service]).toStrictEqual([
      {
        zone: 'main',
        suffix: '.handler.ts',
        target: true,
        imports: ['service', 'contract', 'schema', 'kernel', 'ipc'],
        anyPackage: false,
        exports: { shape: 'class', suffix: 'Handler' },
      },
      {
        zone: 'main',
        suffix: '.service.ts',
        target: true,
        imports: ['provider', 'repository', 'service', 'port', 'schema', 'kernel', 'contract'],
        anyPackage: false,
        exports: { shape: 'class', suffix: 'Service' },
      },
    ]);
  });

  test('[ROLES-BUS-U07] the renderer roles: view, component, hook and asset', () => {
    expect([ROLES.view, ROLES.component, ROLES.hook, ROLES.asset]).toStrictEqual([
      {
        zone: 'renderer',
        suffix: '.view.tsx',
        target: true,
        imports: [
          'component',
          'pattern',
          'primitive',
          'hook',
          'kernel',
          'schema',
          'contract',
          'asset',
        ],
        anyPackage: false,
        exports: { shape: 'component', suffix: 'View' },
      },
      {
        zone: 'renderer',
        suffix: '.component.tsx',
        target: true,
        imports: [
          'component',
          'pattern',
          'primitive',
          'hook',
          'kernel',
          'schema',
          'contract',
          'asset',
        ],
        anyPackage: false,
        exports: { shape: 'component', suffix: 'Component' },
      },
      {
        zone: 'renderer',
        suffix: '.hook.ts',
        target: true,
        imports: ['hook', 'kernel', 'schema', 'contract', 'bridge', 'catalog', 'reducer'],
        anyPackage: false,
        exports: { shape: 'hook', suffix: '' },
      },
      { zone: 'renderer', target: false, imports: [], anyPackage: false },
    ]);
  });

  test('[ROLES-BUS-U11] the schema role lives in shared and imports only schemas and the kernel', () => {
    expect(ROLES.schema).toStrictEqual({
      zone: 'shared',
      suffix: '.schema.ts',
      target: false,
      imports: ['schema', 'kernel'],
      anyPackage: false,
    });
  });

  test('[ROLES-BUS-U12] the repository role is a tested main class over providers and schemas', () => {
    expect(ROLES.repository).toStrictEqual({
      zone: 'main',
      suffix: '.repository.ts',
      target: true,
      imports: ['provider', 'schema', 'kernel', 'contract'],
      anyPackage: false,
      exports: { shape: 'class', suffix: 'Repository' },
    });
  });
});

describe('ROLES of the design system', () => {
  test('[ROLES-BUS-U13] primitives and patterns are tested components exported without a suffix', () => {
    expect([ROLES.primitive, ROLES.pattern]).toStrictEqual([
      {
        zone: 'renderer',
        suffix: '.primitive.tsx',
        target: true,
        imports: ['primitive', 'asset'],
        anyPackage: false,
        exports: { shape: 'component', suffix: '' },
      },
      {
        zone: 'renderer',
        suffix: '.pattern.tsx',
        target: true,
        imports: ['primitive', 'pattern'],
        anyPackage: false,
        exports: { shape: 'component', suffix: '' },
      },
    ]);
  });

  test('[ROLES-BUS-U14] the tokens folder lives in the renderer and holds no code to test', () => {
    expect(ROLES.tokens).toStrictEqual({
      zone: 'renderer',
      target: false,
      imports: [],
      anyPackage: false,
    });
  });
});

describe('zoneOf', () => {
  test('[ROLES-BUS-U08] the first folder of a src path is its process', () => {
    expect(zoneOf('shared/kernel/result.ts')).toBe('shared');
    expect(zoneOf('main/index.ts')).toBe('main');
    expect(zoneOf('preload/index.ts')).toBe('preload');
    expect(zoneOf('renderer/src/main.tsx')).toBe('renderer');
  });

  test('[ROLES-BUS-U09] any other first folder has no process', () => {
    expect(zoneOf('other/main/x.ts')).toBeUndefined();
    expect(zoneOf('mainly/x.ts')).toBeUndefined();
    expect(zoneOf('')).toBeUndefined();
  });

  test('[ROLES-BUS-U10] a file at the root of a process folder name is that process', () => {
    expect(zoneOf('main')).toBe('main');
  });
});

describe('renderer data roles', () => {
  test('[ROLES-BUS-U17] the catalog is renderer data named after the language, the reducer a tested function', () => {
    expect([ROLES.catalog, ROLES.reducer]).toStrictEqual([
      {
        zone: 'renderer',
        suffix: '.catalog.ts',
        target: false,
        imports: ['catalog', 'kernel', 'schema'],
        anyPackage: false,
        exports: { shape: 'value', suffix: 'Catalog' },
      },
      {
        zone: 'renderer',
        suffix: '.reducer.ts',
        target: true,
        imports: ['reducer', 'kernel', 'schema'],
        anyPackage: false,
        exports: { shape: 'function', suffix: 'Reducer' },
      },
    ]);
  });
});

describe('server zone', () => {
  test('[ROLES-BUS-U15] the server folder is its own process', () => {
    expect(zoneOf('server/index.ts')).toBe('server');
    expect(zoneOf('server/modules/host/services/status.service.ts')).toBe('server');
    expect(zoneOf('server')).toBe('server');
    expect(zoneOf('servers/x.ts')).toBeUndefined();
  });

  test('[ROLES-BUS-U16] main and server are the Node processes, the others are not', () => {
    expect(
      (['main', 'server', 'shared', 'preload', 'renderer', undefined] as const).map(isNodeZone),
    ).toStrictEqual([true, true, false, false, false, false]);
  });
});
