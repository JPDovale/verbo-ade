import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../repositories/manifests.repository';
import { OpenedRepository } from '../repositories/opened.repository';
import { DescribeService } from './describe.service';
import { ContextService } from './context.service';
import { FoldersService } from './folders.service';
import { LocateService } from './locate.service';
import { PersonService } from './person.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-context-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/**
 * Uma máquina com a Loja (o repositório principal, com o `verbo.yaml` dado), a API clonada ao lado
 * dela e o site clonado noutro lugar, com outro nome; cada um com o seu `origin`.
 */
function world(manifest = 'version: 1\nname: Loja\n') {
  const repos = folder();
  const shop = join(repos, 'loja');
  const api = join(repos, 'api');
  const web = join(folder(), 'site');
  [shop, api, web].forEach((path) => mkdirSync(path));
  mkdirSync(join(shop, '.verbo'));
  writeFileSync(join(shop, '.verbo/verbo.yaml'), manifest);
  const git = new FixedMock([shop, api, web]);
  git.origins.set(shop, 'git@github.com:ana/loja.git');
  git.origins.set(api, 'https://github.com/ana/api.git');
  git.origins.set(web, 'git@github.com:ana/web.git');
  const manifests = new ManifestsRepository(new FsAdapter('/'));
  const own = folder();
  const opened = new OpenedRepository(new FsAdapter(own));
  const described = new DescribeService(manifests, new PersonService(git));
  const folders = new FoldersService(manifests, new LocateService(git, opened));
  const verbo = (): string => readFileSync(join(shop, '.verbo/verbo.yaml'), 'utf8');
  return { shop, api, web, git, manifests, opened, described, folders, own, verbo };
}

describe('ContextService', () => {
  test('[PJCTXS-BUS-U01] from the main repository of an open project, the other folders that are on this machine', async () => {
    const w = world(
      'version: 1\nname: Loja\nfolders:\n  - remote: https://github.com/ana/api.git\n    name: api\n  - remote: git@github.com:ana/web.git\n    name: web\n',
    );
    w.opened.add(w.shop);
    w.opened.clone('github.com/ana/web', w.web);
    const context = new ContextService(w.opened, w.folders, w.described);
    expect(await context.execute(w.shop)).toStrictEqual({
      ok: true,
      value: [
        { name: 'api', path: w.api },
        { name: 'web', path: w.web },
      ],
    });
  });

  test('[PJCTXS-BUS-U02] from one of the folders, the main repository (by its name) and the others; from a folder of no context, none', async () => {
    const w = world(
      'version: 1\nname: Loja\nfolders:\n  - remote: https://github.com/ana/api.git\n    name: api\n  - remote: git@github.com:ana/web.git\n    name: web\n',
    );
    w.opened.add(w.shop);
    const context = new ContextService(w.opened, w.folders, w.described);
    expect(await context.execute(w.api)).toStrictEqual({
      ok: true,
      value: [{ name: 'Loja', path: w.shop }],
    });
    expect(await context.execute(w.web)).toStrictEqual({ ok: true, value: [] });
  });
});
