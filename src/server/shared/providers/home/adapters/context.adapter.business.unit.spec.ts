import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ContextAdapter } from './context.adapter';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const SHOP =
  'version: 1\nname: Loja\nfolders:\n  - remote: git@github.com:ana/api.git\n    name: api\n';

/**
 * A Loja aberta nesta máquina, principal de um contexto que lista a API; a API clonada ao lado e
 * anotada no `projects.yaml`; o site clonado, mas fora de qualquer contexto.
 */
function world(opened?: string) {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-home-'));
  roots.push(dir);
  const secret = join(dir, 'secret');
  const shop = join(dir, 'loja');
  const api = join(dir, 'api');
  const web = join(dir, 'web');
  mkdirSync(join(shop, '.verbo'), { recursive: true });
  mkdirSync(secret);
  writeFileSync(join(shop, '.verbo/verbo.yaml'), SHOP);
  writeFileSync(
    join(secret, 'projects.yaml'),
    opened ??
      `version: 1\nprojects:\n  - ${shop}\nclones:\n  github.com/ana/api: ${api}\n  github.com/ana/web: ${web}\n`,
  );
  const home = new ContextAdapter(secret);
  return { shop, api, web, secret, home };
}

/** Um sandbox no `sandboxes.yaml`, numa cópia em `/copias`. */
function sandbox(id: string, project: string): string {
  return `  - id: ${id}\n    project: ${project}\n    name: ${id}\n    path: /copias/${id}\n    from: main\n    branch: null\n    ports: {}\n    open: null\n    prepared: false\n    created: 2026-12-08T10:00:00Z\n`;
}

describe('ContextAdapter', () => {
  test('[HOMCTX-BUS-U01] an open project is its own home', () => {
    const w = world();
    expect(w.home.home(w.shop)).toStrictEqual({ ok: true, value: w.shop });
  });

  test('[HOMCTX-BUS-U02] the clone of a folder of the context lives in the primary that lists it', () => {
    const w = world();
    expect(w.home.home(w.api)).toStrictEqual({ ok: true, value: w.shop });
  });

  test('[HOMCTX-BUS-U03] a clone that no open context lists stays in its own home', () => {
    const w = world();
    expect(w.home.home(w.web)).toStrictEqual({ ok: true, value: w.web });
  });

  test('[HOMCTX-BUS-U04] without a projects.yaml that holds, every project is its own home', () => {
    const w = world('version: dois\n');
    expect(w.home.home(w.api)).toStrictEqual({ ok: true, value: w.api });
  });

  test('[HOMCTX-BUS-U05] a primary whose verbo.yaml does not hold houses no folder', () => {
    const w = world();
    writeFileSync(join(w.shop, '.verbo/verbo.yaml'), 'folders: muitas\n');
    expect(w.home.home(w.api)).toStrictEqual({ ok: true, value: w.api });
  });

  test('[HOMCTX-BUS-U06] a sandbox of a folder of the context lives in the same primary, and one of the primary keeps its own .verbo', () => {
    const w = world();
    writeFileSync(
      join(w.secret, 'sandboxes.yaml'),
      `version: 1\nsandboxes:\n${sandbox('login', w.api)}${sandbox('vitrine', w.shop)}`,
    );
    expect(w.home.home('/copias/login')).toStrictEqual({ ok: true, value: w.shop });
    expect(w.home.home('/copias/vitrine')).toStrictEqual({ ok: true, value: '/copias/vitrine' });
  });

  test('[HOMCTX-BUS-U07] a folder of the context that is also open as a project still lives in the primary', () => {
    const w = world();
    writeFileSync(
      join(w.secret, 'projects.yaml'),
      `version: 1\nprojects:\n  - ${w.api}\n  - ${w.shop}\nclones:\n  github.com/ana/api: ${w.api}\n`,
    );
    expect(w.home.home(w.api)).toStrictEqual({ ok: true, value: w.shop });
    expect(w.home.home(w.shop)).toStrictEqual({ ok: true, value: w.shop });
  });
});
