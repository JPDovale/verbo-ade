/** Os processos do Electron (e o código universal que os três compartilham). */
export type Zone = 'shared' | 'main' | 'preload' | 'renderer';

export const ROLE_NAMES = [
  'kernel',
  'contract',
  'bridge',
  'ipc',
  'config',
  'provider',
  'adapter',
  'mock',
  'handler',
  'service',
  'view',
  'component',
  'hook',
  'asset',
] as const;

export type Role = (typeof ROLE_NAMES)[number];

/** O nome exportado que um papel exige do arquivo. */
export type ExportShape = 'class' | 'component' | 'hook';

export interface RoleRule {
  readonly zone: Zone;
  /** O final do nome do arquivo (`.handler.ts`); undefined: `<nome>.ts`. */
  readonly suffix?: string;
  /** Tem código de runtime que uma spec precisa cobrir. */
  readonly target: boolean;
  /** Os papéis que um arquivo deste papel pode importar (IMAGO-S006). */
  readonly imports: readonly Role[];
  /** Pode importar qualquer pacote (só os adapters: a integração mora neles). */
  readonly anyPackage: boolean;
  /** O único valor exportado e o sufixo do nome dele (IMAGO-S008). */
  readonly exports?: { readonly shape: ExportShape; readonly suffix: string };
}

const CLASS = (suffix: string) => ({ shape: 'class', suffix }) as const;

export const ROLES: Readonly<Record<Role, RoleRule>> = {
  kernel: { zone: 'shared', target: true, imports: ['kernel'], anyPackage: false },
  contract: {
    zone: 'shared',
    suffix: '.contract.ts',
    target: false,
    imports: ['kernel'],
    anyPackage: false,
  },
  bridge: {
    zone: 'shared',
    suffix: '.bridge.ts',
    target: false,
    imports: ['contract', 'kernel'],
    anyPackage: false,
  },
  ipc: { zone: 'main', target: true, imports: ['ipc', 'kernel', 'contract'], anyPackage: false },
  config: { zone: 'main', target: true, imports: ['kernel'], anyPackage: false },
  provider: {
    zone: 'main',
    suffix: '.provider.ts',
    target: false,
    imports: ['kernel', 'ipc', 'contract'],
    anyPackage: false,
    exports: CLASS('Provider'),
  },
  adapter: {
    zone: 'main',
    suffix: '.adapter.ts',
    target: true,
    imports: ['provider', 'kernel', 'ipc', 'config', 'contract'],
    anyPackage: true,
    exports: CLASS('Adapter'),
  },
  mock: {
    zone: 'main',
    suffix: '.mock.ts',
    target: false,
    imports: ['provider', 'kernel', 'contract'],
    anyPackage: false,
    exports: CLASS('Mock'),
  },
  handler: {
    zone: 'main',
    suffix: '.handler.ts',
    target: true,
    imports: ['service', 'contract', 'kernel', 'ipc'],
    anyPackage: false,
    exports: CLASS('Handler'),
  },
  service: {
    zone: 'main',
    suffix: '.service.ts',
    target: true,
    imports: ['provider', 'service', 'kernel', 'contract'],
    anyPackage: false,
    exports: CLASS('Service'),
  },
  view: {
    zone: 'renderer',
    suffix: '.view.tsx',
    target: true,
    imports: ['component', 'hook', 'kernel', 'contract', 'asset'],
    anyPackage: false,
    exports: { shape: 'component', suffix: 'View' },
  },
  component: {
    zone: 'renderer',
    suffix: '.component.tsx',
    target: true,
    imports: ['component', 'hook', 'kernel', 'contract', 'asset'],
    anyPackage: false,
    exports: { shape: 'component', suffix: 'Component' },
  },
  hook: {
    zone: 'renderer',
    suffix: '.hook.ts',
    target: true,
    imports: ['hook', 'kernel', 'contract', 'bridge'],
    anyPackage: false,
    exports: { shape: 'hook', suffix: '' },
  },
  asset: { zone: 'renderer', target: false, imports: [], anyPackage: false },
};

/** O processo de um caminho de `src` (`main/x.ts` → `main`). */
export function zoneOf(path: string): Zone | undefined {
  const first = path.split('/')[0];
  return first === 'shared' || first === 'main' || first === 'preload' || first === 'renderer'
    ? first
    : undefined;
}
