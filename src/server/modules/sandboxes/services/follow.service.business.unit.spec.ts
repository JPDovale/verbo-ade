import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { OpenedRepository } from '../../projects/repositories/opened.repository';
import { BranchesService } from '../../projects/services/branches.service';
import { FoldersService } from '../../projects/services/folders.service';
import { LocateService } from '../../projects/services/locate.service';
import { RecordsRepository } from '../repositories/records.repository';
import { CheckoutService } from './checkout.service';
import { CompanionsService } from './companions.service';
import { FollowService } from './follow.service';
import { RegisterService } from './register.service';

const AT = '2026-12-08T10:00:00.000Z';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-context-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/**
 * Um contexto: a Loja (o principal) com a API clonada ao lado e o site listado mas sem clone aqui;
 * os registros dos sandboxes e a pasta das cópias.
 */
function world() {
  const repos = folder();
  const shop = join(repos, 'loja');
  const api = join(repos, 'api');
  mkdirSync(join(shop, '.verbo'), { recursive: true });
  mkdirSync(join(api, '.verbo'), { recursive: true });
  writeFileSync(
    join(shop, '.verbo/verbo.yaml'),
    'version: 1\nname: Loja\nfolders:\n  - remote: git@github.com:ana/api.git\n    name: api\n  - remote: git@github.com:ana/web.git\n    name: web\n',
  );
  const git = new FixedMock([shop, api]);
  git.origins.set(shop, 'git@github.com:ana/loja.git');
  git.origins.set(api, 'git@github.com:ana/api.git');
  const disk = new FsAdapter('/');
  const manifests = new ManifestsRepository(disk);
  const opened = new OpenedRepository(new FsAdapter(folder()));
  const folders = new FoldersService(manifests, new LocateService(git, opened));
  const records = new RecordsRepository(new FsAdapter(folder()));
  const copies = folder();
  const clock = new FixedClock(AT);
  const register = new RegisterService(records, git, new FsAdapter(copies), clock);
  const follow = new FollowService(
    new BranchesService(git, manifests),
    new CheckoutService(git, new FsAdapter(copies), clock),
    records,
  );
  const companions = new CompanionsService(folders, records, register, follow);
  const task: SandboxRecord = {
    id: 'busca-x9',
    project: shop,
    name: 'Busca',
    path: join(copies, 'busca-x9'),
    from: 'main',
    branch: 'verbo/busca',
    ports: {},
    open: null,
    prepared: false,
    created: AT,
    kind: 'task',
    chat: 'chat-1',
  };
  records.put(task);
  return { shop, api, copies, git, disk, records, register, follow, companions, task };
}

describe('FollowService', () => {
  test('[SBFOLS-BUS-U01] the folder gets a worktree on the same branch, new from its own base, of the same kind and chat, noted as following the sandbox of the primary', async () => {
    const w = world();
    const path = join(w.copies, 'busca-t1');
    expect(await w.follow.execute(w.api, w.task)).toStrictEqual({
      ok: true,
      value: {
        id: 'busca-t1',
        project: w.api,
        name: 'Busca',
        path,
        from: 'main',
        branch: 'verbo/busca',
        ports: {},
        open: null,
        prepared: false,
        created: AT,
        kind: 'task',
        chat: 'chat-1',
        context: 'busca-x9',
      },
    });
    expect(w.git.worktrees).toStrictEqual([
      { path, checkout: { from: 'main', branch: 'verbo/busca' } },
    ]);
  });

  test('[SBFOLS-BUS-U02] a sandbox on a detached HEAD takes no worktree along', async () => {
    const w = world();
    expect(await w.follow.execute(w.api, { ...w.task, branch: null })).toStrictEqual({
      ok: true,
      value: null,
    });
    expect(w.git.worktrees).toStrictEqual([]);
  });
});
