import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../repositories/manifests.repository';
import { OpenedRepository } from '../repositories/opened.repository';
import { StructureRepository } from '../repositories/structure.repository';
import { PromoteService } from '../services/promote.service';
import { PromoteHandler } from './promote.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-promote-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A Loja, principal do contexto, e a API clonada ao lado, uma das pastas dele. */
function world() {
  const repos = folder();
  const shop = join(repos, 'loja');
  const api = join(repos, 'api');
  mkdirSync(join(shop, '.verbo'), { recursive: true });
  mkdirSync(api);
  writeFileSync(
    join(shop, '.verbo/verbo.yaml'),
    'version: 1\nname: Loja\nfolders:\n  - remote: git@github.com:ana/api.git\n    name: api\n',
  );
  const git = new FixedMock([shop, api]);
  git.origins.set(shop, 'git@github.com:ana/loja.git');
  git.origins.set(api, 'git@github.com:ana/api.git');
  const disk = new FsAdapter('/');
  const opened = new OpenedRepository(new FsAdapter(folder()));
  const service = new PromoteService(
    git,
    new ManifestsRepository(disk),
    opened,
    new StructureRepository(disk),
  );
  return {
    shop,
    api,
    verbo: (path: string) => readFileSync(join(path, '.verbo/verbo.yaml'), 'utf8'),
    promote: new PromoteHandler(service),
  };
}

describe('PromoteHandler', () => {
  test('[PJPRMH-BUS-U01] the folder becomes the primary of the context, and its path comes back', async () => {
    const w = world();
    expect(await w.promote.handle({ path: w.shop, folder: w.api })).toStrictEqual({
      ok: true,
      value: { path: w.api },
    });
    expect(w.verbo(w.shop)).toBe('version: 1\nname: Loja\ncontext: git@github.com:ana/api.git\n');
  });
});
