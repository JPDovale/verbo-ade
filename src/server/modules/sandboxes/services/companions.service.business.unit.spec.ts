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

describe('CompanionsService', () => {
  test('[SBCMPS-BUS-U01] the copy of a task takes the worktree of each folder found here on the same branch, once; a folder without a clone here stays out', async () => {
    const w = world();
    const first = await w.companions.execute(w.task.id);
    const again = await w.companions.execute(w.task.id);
    expect(
      [first, again].map(
        (group) =>
          group.ok && group.value.companions.map((one) => [one.project, one.branch, one.context]),
      ),
    ).toStrictEqual([[[w.api, 'verbo/busca', 'busca-x9']], [[w.api, 'verbo/busca', 'busca-x9']]]);
    expect(w.git.worktrees.length).toBe(1);
  });

  test('[SBCMPS-BUS-U02] the sandbox of the root of the primary takes the root of each folder, registered once and noted as following it', async () => {
    const w = world();
    await w.register.execute(w.shop);
    const group = await w.companions.execute('main-t1');
    expect(group.ok && group.value.companions.map((one) => [one.path, one.context])).toStrictEqual([
      [w.api, 'main-t1'],
    ]);
    expect(w.git.worktrees).toStrictEqual([]);
  });

  test('[SBCMPS-BUS-U03] a sandbox that already follows another takes none', async () => {
    const w = world();
    w.records.put({ ...w.task, id: 'outro-x8', context: 'busca-x9' });
    expect(await w.companions.execute('outro-x8')).toStrictEqual({
      ok: true,
      value: { leader: { ...w.task, id: 'outro-x8', context: 'busca-x9' }, companions: [] },
    });
  });
});
