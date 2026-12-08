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
  const locate = new LocateService(git, opened);
  const verbo = (): string => readFileSync(join(shop, '.verbo/verbo.yaml'), 'utf8');
  return { shop, api, web, git, manifests, opened, described, locate, own, verbo };
}

describe('LocateService', () => {
  test('[PJLOCS-BUS-U01] the clone beside the project, with the same origin, is found and noted; one elsewhere is not', async () => {
    const w = world();
    expect(await w.locate.execute(w.shop, 'git@github.com:ana/api.git')).toStrictEqual({
      ok: true,
      value: w.api,
    });
    expect(w.opened.clones()).toStrictEqual({ ok: true, value: { 'github.com/ana/api': w.api } });
    expect(await w.locate.execute(w.shop, 'git@github.com:ana/web.git')).toStrictEqual({
      ok: true,
      value: null,
    });
  });

  test('[PJLOCS-BUS-U02] a noted clone is where it is until its origin changes', async () => {
    const w = world();
    w.opened.clone('github.com/ana/web', w.web);
    expect(await w.locate.execute(w.shop, 'git@github.com:ana/web.git')).toStrictEqual({
      ok: true,
      value: w.web,
    });
    w.git.origins.set(w.web, 'git@github.com:bia/outro.git');
    expect(await w.locate.execute(w.shop, 'git@github.com:ana/web.git')).toStrictEqual({
      ok: true,
      value: null,
    });
  });
});
