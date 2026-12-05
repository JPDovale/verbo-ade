/**
 * Os processos: os três do Electron, o servidor (Node puro, sem Electron) e o código universal que
 * todos compartilham.
 */
export type Zone = 'shared' | 'main' | 'server' | 'preload' | 'renderer';

/** Os processos de Node com a arquitetura de handlers, services e providers: o main e o servidor. */
export function isNodeZone(zone: Zone | undefined): boolean {
  return zone === 'main' || zone === 'server';
}

export const ROLE_NAMES = [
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
] as const;

export type Role = (typeof ROLE_NAMES)[number];

/** O nome exportado que um papel exige do arquivo. */
export type ExportShape = 'class' | 'component' | 'hook' | 'function' | 'value';

export interface RoleRule {
  readonly zone: Zone;
  /** O final do nome do arquivo (`.handler.ts`); undefined: `<nome>.ts`. */
  readonly suffix?: string;
  /** Tem código de runtime que uma spec precisa cobrir. */
  readonly target: boolean;
  /** Os papéis que um arquivo deste papel pode importar (VERBO-S006). */
  readonly imports: readonly Role[];
  /** Pode importar qualquer pacote (só os adapters: a integração mora neles). */
  readonly anyPackage: boolean;
  /** O único valor exportado e o sufixo do nome dele (VERBO-S008). */
  readonly exports?: { readonly shape: ExportShape; readonly suffix: string };
}

const CLASS = (suffix: string) => ({ shape: 'class', suffix }) as const;

export const ROLES: Readonly<Record<Role, RoleRule>> = {
  kernel: { zone: 'shared', target: true, imports: ['kernel'], anyPackage: false },
  schema: {
    zone: 'shared',
    suffix: '.schema.ts',
    target: false,
    imports: ['schema', 'kernel'],
    anyPackage: false,
  },
  contract: {
    zone: 'shared',
    suffix: '.contract.ts',
    target: false,
    imports: ['schema', 'kernel'],
    anyPackage: false,
  },
  bridge: {
    zone: 'shared',
    suffix: '.bridge.ts',
    target: false,
    imports: ['contract', 'schema', 'kernel'],
    anyPackage: false,
  },
  ipc: { zone: 'main', target: true, imports: ['ipc', 'kernel', 'contract'], anyPackage: false },
  config: { zone: 'main', target: true, imports: ['kernel'], anyPackage: false },
  provider: {
    zone: 'main',
    suffix: '.provider.ts',
    target: false,
    imports: ['kernel', 'schema', 'ipc', 'contract'],
    anyPackage: false,
    exports: CLASS('Provider'),
  },
  adapter: {
    zone: 'main',
    suffix: '.adapter.ts',
    target: true,
    imports: ['provider', 'kernel', 'schema', 'ipc', 'config', 'contract'],
    anyPackage: true,
    exports: CLASS('Adapter'),
  },
  mock: {
    zone: 'main',
    suffix: '.mock.ts',
    target: false,
    imports: ['provider', 'kernel', 'schema', 'contract'],
    anyPackage: false,
    exports: CLASS('Mock'),
  },
  repository: {
    zone: 'main',
    suffix: '.repository.ts',
    target: true,
    imports: ['provider', 'schema', 'kernel', 'contract'],
    anyPackage: false,
    exports: CLASS('Repository'),
  },
  /**
   * A porta de um módulo do servidor (`public.port.ts`): só tipos, o que os outros módulos enxergam
   * dele (VERBO-S030). Recortes dos repositories e services do próprio módulo.
   */
  port: {
    zone: 'server',
    suffix: '.port.ts',
    target: false,
    imports: ['repository', 'service', 'provider', 'schema', 'kernel', 'contract'],
    anyPackage: false,
  },
  handler: {
    zone: 'main',
    suffix: '.handler.ts',
    target: true,
    imports: ['service', 'contract', 'schema', 'kernel', 'ipc'],
    anyPackage: false,
    exports: CLASS('Handler'),
  },
  service: {
    zone: 'main',
    suffix: '.service.ts',
    target: true,
    imports: ['provider', 'repository', 'service', 'port', 'schema', 'kernel', 'contract'],
    anyPackage: false,
    exports: CLASS('Service'),
  },
  view: {
    zone: 'renderer',
    suffix: '.view.tsx',
    target: true,
    imports: ['component', 'pattern', 'primitive', 'hook', 'kernel', 'schema', 'contract', 'asset'],
    anyPackage: false,
    exports: { shape: 'component', suffix: 'View' },
  },
  component: {
    zone: 'renderer',
    suffix: '.component.tsx',
    target: true,
    imports: ['component', 'pattern', 'primitive', 'hook', 'kernel', 'schema', 'contract', 'asset'],
    anyPackage: false,
    exports: { shape: 'component', suffix: 'Component' },
  },
  hook: {
    zone: 'renderer',
    suffix: '.hook.ts',
    target: true,
    imports: ['hook', 'kernel', 'schema', 'contract', 'bridge', 'catalog', 'reducer'],
    anyPackage: false,
    exports: { shape: 'hook', suffix: '' },
  },
  primitive: {
    zone: 'renderer',
    suffix: '.primitive.tsx',
    target: true,
    imports: ['primitive', 'asset'],
    anyPackage: false,
    exports: { shape: 'component', suffix: '' },
  },
  pattern: {
    zone: 'renderer',
    suffix: '.pattern.tsx',
    target: true,
    imports: ['primitive', 'pattern'],
    anyPackage: false,
    exports: { shape: 'component', suffix: '' },
  },
  /** `tokens.css`: os tokens do Tailwind (`@theme`) e os estilos de base; nenhum código. */
  tokens: { zone: 'renderer', target: false, imports: [], anyPackage: false },
  asset: { zone: 'renderer', target: false, imports: [], anyPackage: false },
  /**
   * Os textos de um idioma (`pt.catalog.ts`): só dados, com chaves, e as frases que recebem o que já
   * vem formatado. O hook de texto do módulo escolhe o catálogo do idioma.
   */
  catalog: {
    zone: 'renderer',
    suffix: '.catalog.ts',
    target: false,
    imports: ['catalog', 'kernel', 'schema'],
    anyPackage: false,
    exports: { shape: 'value', suffix: 'Catalog' },
  },
  /** Um estado da interface como função pura (`tiles.reducer.ts`): o hook guarda, o reducer decide. */
  reducer: {
    zone: 'renderer',
    suffix: '.reducer.ts',
    target: true,
    imports: ['reducer', 'kernel', 'schema'],
    anyPackage: false,
    exports: { shape: 'function', suffix: 'Reducer' },
  },
};

/** O processo de um caminho de `src` (`main/x.ts` → `main`). */
export function zoneOf(path: string): Zone | undefined {
  const first = path.split('/')[0];
  return first === 'shared' ||
    first === 'main' ||
    first === 'server' ||
    first === 'preload' ||
    first === 'renderer'
    ? first
    : undefined;
}
