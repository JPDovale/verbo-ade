import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../repositories/manifests.repository';
import { OpenedRepository } from '../repositories/opened.repository';
import { DescribeService } from './describe.service';
import { LocateService } from './locate.service';
import { PersonService } from './person.service';
import { PrimaryService } from './primary.service';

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
  const primary = new PrimaryService(manifests, new LocateService(git, opened));
  const verbo = (): string => readFileSync(join(shop, '.verbo/verbo.yaml'), 'utf8');
  return { shop, api, web, git, manifests, opened, described, primary, own, verbo };
}

describe('PrimaryService', () => {
  test('[PJPRIS-BUS-U01] a repository that became a folder of another context points to its primary, found beside it; a primary points to none', async () => {
    const w = world();
    mkdirSync(join(w.api, '.verbo'));
    writeFileSync(
      join(w.api, '.verbo/verbo.yaml'),
      'version: 1\nname: Loja\ncontext: git@github.com:ana/loja.git\n',
    );
    expect(await w.primary.execute(w.api)).toStrictEqual({
      ok: true,
      value: { remote: 'git@github.com:ana/loja.git', name: 'loja', path: w.shop },
    });
    expect(await w.primary.execute(w.shop)).toStrictEqual({ ok: true, value: null });
  });
});
