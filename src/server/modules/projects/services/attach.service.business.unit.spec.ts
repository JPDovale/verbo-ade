import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../repositories/manifests.repository';
import { OpenedRepository } from '../repositories/opened.repository';
import { DescribeService } from './describe.service';
import { AttachService } from './attach.service';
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

/** O serviço de juntar pastas, na máquina dada. */
function attaching(w: ReturnType<typeof world>): AttachService {
  return new AttachService(w.git, w.manifests, w.opened, w.folders);
}

describe('AttachService', () => {
  test('[PJATTS-BUS-U01] a folder inside a repository joins the context by the origin of the repository, versioned in the verbo.yaml of the project, and the clone is noted on this machine', async () => {
    const w = world();
    expect(await attaching(w).execute(w.shop, `${w.web}/src`)).toStrictEqual({
      ok: true,
      value: [{ remote: 'git@github.com:ana/web.git', name: 'web', path: w.web }],
    });
    expect(w.verbo()).toBe(
      'version: 1\nname: Loja\nfolders:\n  - remote: git@github.com:ana/web.git\n    name: web\n',
    );
    expect(w.opened.clones()).toStrictEqual({ ok: true, value: { 'github.com/ana/web': w.web } });
  });

  test('[PJATTS-BUS-U02] a repository already in the context (by any form of its address) is only located here, and the verbo.yaml stays', async () => {
    const listed =
      'version: 1\nname: Loja\nbase: main\nfolders:\n  - remote: https://github.com/ana/web\n    name: web\n';
    const w = world(listed);
    expect(await attaching(w).execute(w.shop, w.web)).toStrictEqual({
      ok: true,
      value: [{ remote: 'https://github.com/ana/web', name: 'web', path: w.web }],
    });
    expect(w.verbo()).toBe(listed);
  });

  test('[PJATTS-BUS-U03] a repository without origin, the main repository itself (or another clone of it) and a folder outside git are refused, and nothing changes', async () => {
    const w = world();
    w.git.origins.delete(w.api);
    const attach = attaching(w);
    expect(await attach.execute(w.shop, w.api)).toStrictEqual({
      ok: false,
      error: {
        code: 'no-origin',
        message: `O repositório em ${w.api} não tem origin: é pelo endereço dele que os outros devs acham o mesmo repositório no contexto.`,
      },
    });
    w.git.origins.set(w.web, 'https://github.com/ana/loja');
    const refused = {
      ok: false,
      error: {
        code: 'same-repository',
        message: 'Esta pasta é o próprio repositório principal do contexto.',
      },
    };
    expect(await attach.execute(w.shop, `${w.shop}/.verbo`)).toStrictEqual(refused);
    expect(await attach.execute(w.shop, w.web)).toStrictEqual(refused);
    expect(await attach.execute(w.shop, w.own)).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: `${w.own} não está num repositório git.` },
    });
    expect(w.verbo()).toBe('version: 1\nname: Loja\n');
    expect(w.opened.clones()).toStrictEqual({ ok: true, value: {} });
  });

  test('[PJATTS-BUS-U04] a repository that is a folder of another context takes no folders of its own, and its verbo.yaml stays', async () => {
    const w = world('version: 1\nname: Loja\ncontext: git@github.com:ana/central.git\n');
    expect(await attaching(w).execute(w.shop, w.api)).toStrictEqual({
      ok: false,
      error: {
        code: 'member',
        message:
          'Este repositório é uma pasta do contexto de git@github.com:ana/central.git: junte as pastas pelo principal.',
      },
    });
    expect(w.verbo()).toBe('version: 1\nname: Loja\ncontext: git@github.com:ana/central.git\n');
  });

  test('[PJATTS-BUS-U05] a worktree of a repository is refused (it can go away): the clone is what joins', async () => {
    const w = world();
    const copy = join(folder(), 'web-login');
    await w.git.addWorktree(w.web, copy, { from: 'main', branch: null });
    expect(await attaching(w).execute(w.shop, copy)).toStrictEqual({
      ok: false,
      error: {
        code: 'worktree',
        message: `${copy} é uma worktree de ${w.web}: indique o clone do repositório, não uma cópia de trabalho.`,
      },
    });
    expect(w.verbo()).toBe('version: 1\nname: Loja\n');
  });

  test('[PJATTS-BUS-U06] a folder without verbo.yaml gets one with its name, and one that has it keeps it', async () => {
    const w = world();
    mkdirSync(join(w.api, '.verbo'));
    writeFileSync(join(w.api, '.verbo/verbo.yaml'), 'version: 1\nname: API\nbase: develop\n');
    expect((await attaching(w).execute(w.shop, w.web)).ok).toBe(true);
    expect((await attaching(w).execute(w.shop, w.api)).ok).toBe(true);
    expect(readFileSync(join(w.web, '.verbo/verbo.yaml'), 'utf8')).toBe('version: 1\nname: web\n');
    expect(readFileSync(join(w.api, '.verbo/verbo.yaml'), 'utf8')).toBe(
      'version: 1\nname: API\nbase: develop\n',
    );
  });
});
