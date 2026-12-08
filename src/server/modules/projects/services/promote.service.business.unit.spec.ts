import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../repositories/manifests.repository';
import { OpenedRepository } from '../repositories/opened.repository';
import { StructureRepository } from '../repositories/structure.repository';
import { PromoteService } from './promote.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-promote-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O `verbo.yaml` do repositório. */
function verbo(path: string): string {
  return readFileSync(join(path, '.verbo/verbo.yaml'), 'utf8');
}

const CONTEXT =
  'version: 1\nname: Loja\nbase: main\nfolders:\n  - remote: git@github.com:ana/api.git\n    name: api\n  - remote: git@github.com:ana/web.git\n    name: web\n';

/**
 * A Loja aberta nesta máquina, principal do contexto (com um agente), a API e o site ao lado; a
 * API com a branch base dela.
 */
function world(manifest = CONTEXT) {
  const repos = folder();
  const shop = join(repos, 'loja');
  const api = join(repos, 'api');
  const web = join(repos, 'web');
  mkdirSync(join(shop, '.verbo/agents/vega'), { recursive: true });
  mkdirSync(join(api, '.verbo'), { recursive: true });
  mkdirSync(web);
  writeFileSync(join(shop, '.verbo/verbo.yaml'), manifest);
  writeFileSync(join(shop, '.verbo/agents/vega/agent.md'), '---\nname: Vega\n---\n');
  writeFileSync(join(api, '.verbo/verbo.yaml'), 'version: 1\nname: api\nbase: develop\n');
  const git = new FixedMock([shop, api, web]);
  git.origins.set(shop, 'git@github.com:ana/loja.git');
  git.origins.set(api, 'git@github.com:ana/api.git');
  git.origins.set(web, 'git@github.com:ana/web.git');
  const disk = new FsAdapter('/');
  const opened = new OpenedRepository(new FsAdapter(folder()));
  opened.add(shop);
  const promote = new PromoteService(
    git,
    new ManifestsRepository(disk),
    opened,
    new StructureRepository(disk),
  );
  return { shop, api, web, git, opened, promote };
}

describe('PromoteService', () => {
  test('[PJPRMS-BUS-U01] a folder of the context becomes the primary: the structure moves to it, its verbo.yaml lists the other folders with the old primary, the old one points to it, and it is the project open here', async () => {
    const w = world();
    expect(await w.promote.execute(w.shop, `${w.api}/src`)).toStrictEqual({
      ok: true,
      value: w.api,
    });
    expect(verbo(w.api)).toBe(
      'version: 1\nname: Loja\nbase: develop\nfolders:\n  - remote: git@github.com:ana/web.git\n    name: web\n  - remote: git@github.com:ana/loja.git\n    name: loja\n',
    );
    expect(verbo(w.shop)).toBe(
      'version: 1\nname: Loja\nbase: main\ncontext: git@github.com:ana/api.git\n',
    );
    expect(existsSync(join(w.api, '.verbo/agents/vega/agent.md'))).toBe(true);
    expect(existsSync(join(w.shop, '.verbo/agents'))).toBe(false);
    expect(w.opened.all()).toStrictEqual({ ok: true, value: [w.api] });
    expect(w.opened.clones()).toStrictEqual({ ok: true, value: { 'github.com/ana/loja': w.shop } });
  });

  test('[PJPRMS-BUS-U02] a repository that is not a folder of the context is refused, and nothing changes', async () => {
    const w = world(
      'version: 1\nname: Loja\nfolders:\n  - remote: git@github.com:ana/web.git\n    name: web\n',
    );
    expect(await w.promote.execute(w.shop, w.api)).toStrictEqual({
      ok: false,
      error: {
        code: 'not-in-context',
        message: `O repositório em ${w.api} não é uma das pastas do contexto.`,
      },
    });
    expect(existsSync(join(w.shop, '.verbo/agents/vega/agent.md'))).toBe(true);
    expect(w.opened.all()).toStrictEqual({ ok: true, value: [w.shop] });
  });

  test('[PJPRMS-BUS-U03] a folder whose .verbo already has agents is refused, and the structure stays where it is', async () => {
    const w = world();
    mkdirSync(join(w.api, '.verbo/agents/lira'), { recursive: true });
    writeFileSync(join(w.api, '.verbo/agents/lira/agent.md'), '---\nname: Lira\n---\n');
    expect(await w.promote.execute(w.shop, w.api)).toStrictEqual({
      ok: false,
      error: {
        code: 'structure-exists',
        message: `A .verbo de ${w.api} já tem agents: tire de lá antes de trocar o principal.`,
      },
    });
    expect(verbo(w.shop)).toBe(CONTEXT);
    expect(existsSync(join(w.shop, '.verbo/agents/vega/agent.md'))).toBe(true);
  });

  test('[PJPRMS-BUS-U04] a primary without origin cannot hand over the context, and nothing changes', async () => {
    const w = world();
    w.git.origins.delete(w.shop);
    expect(await w.promote.execute(w.shop, w.api)).toStrictEqual({
      ok: false,
      error: {
        code: 'no-origin',
        message: `O repositório em ${w.shop} não tem origin: o novo principal precisa dele para achá-lo no contexto.`,
      },
    });
    expect(verbo(w.api)).toBe('version: 1\nname: api\nbase: develop\n');
  });
});
