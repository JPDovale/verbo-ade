import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../repositories/manifests.repository';
import { OpenedRepository } from '../repositories/opened.repository';
import { AttachService } from '../services/attach.service';
import { DetachService } from '../services/detach.service';
import { FoldersService } from '../services/folders.service';
import { LocateService } from '../services/locate.service';
import { PrimaryService } from '../services/primary.service';
import { AttachHandler } from './attach.handler';
import { DetachHandler } from './detach.handler';
import { FoldersHandler } from './folders.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-context-handlers-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A Loja (o principal) e a API clonada ao lado, cada uma com o seu `origin`. */
function world() {
  const repos = folder();
  const shop = join(repos, 'loja');
  const api = join(repos, 'api');
  [shop, api].forEach((path) => mkdirSync(path));
  mkdirSync(join(shop, '.verbo'));
  writeFileSync(join(shop, '.verbo/verbo.yaml'), 'version: 1\nname: Loja\n');
  const git = new FixedMock([shop, api]);
  git.origins.set(shop, 'git@github.com:ana/loja.git');
  git.origins.set(api, 'git@github.com:ana/api.git');
  const manifests = new ManifestsRepository(new FsAdapter('/'));
  const opened = new OpenedRepository(new FsAdapter(folder()));
  const folders = new FoldersService(manifests, new LocateService(git, opened));
  return {
    shop,
    api,
    verbo: () => readFileSync(join(shop, '.verbo/verbo.yaml'), 'utf8'),
    folders: new FoldersHandler(
      folders,
      new PrimaryService(manifests, new LocateService(git, opened)),
    ),
    attach: new AttachHandler(new AttachService(git, manifests, opened, folders)),
    detach: new DetachHandler(new DetachService(manifests, folders)),
  };
}

describe('DetachHandler (validation)', () => {
  test('[PJDETH-VAL-U01] refuses an empty origin, and verbo.yaml stays', async () => {
    const w = world();
    expect(await dispatch(w.detach, { path: w.shop, remote: '' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'remote: Diga o origin do repositório a tirar do contexto.',
      },
    });
    expect(w.verbo()).toBe('version: 1\nname: Loja\n');
  });
});
