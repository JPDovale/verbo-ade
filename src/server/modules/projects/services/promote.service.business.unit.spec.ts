import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { verboFolderOf } from '../../../../shared/kernel/place';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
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

/** A Ana, com o runtime dela para a Vega e a revisão diária ligada. */
const ANA =
  'version: 1\nruntimes:\n  vega:\n    provider: codex\n    model: gpt-5.5\n    reasoningEffort: high\n    approvalPolicy: on-request\n    sandbox: workspace-write\ntriggers:\n  - revisao-diaria\n';

const CONTEXT =
  'version: 1\nname: Loja\nbase: main\nfolders:\n  - remote: git@github.com:ana/api.git\n    name: api\n  - remote: git@github.com:ana/web.git\n    name: web\n';

/**
 * A Loja aberta nesta máquina, principal do contexto (com um agente, uma sala e a Ana com um
 * gatilho ligado), a API (com um `verbo.yaml` só com o nome) e o site ao lado.
 */
function world(
  manifest = CONTEXT,
  faults: (api: string) => Readonly<Record<string, AppError>> = () => ({}),
) {
  const repos = folder();
  const shop = join(repos, 'loja');
  const api = join(repos, 'api');
  const web = join(repos, 'web');
  mkdirSync(join(shop, '.verbo/agents/vega'), { recursive: true });
  mkdirSync(join(api, '.verbo'), { recursive: true });
  mkdirSync(web);
  writeFileSync(join(shop, '.verbo/verbo.yaml'), manifest);
  writeFileSync(join(shop, '.verbo/agents/vega/agent.md'), '---\nname: Vega\n---\n');
  writeFileSync(join(api, '.verbo/verbo.yaml'), 'version: 1\nname: api\n');
  const git = new FixedMock([shop, api, web]);
  git.origins.set(shop, 'git@github.com:ana/loja.git');
  git.origins.set(api, 'git@github.com:ana/api.git');
  git.origins.set(web, 'git@github.com:ana/web.git');
  mkdirSync(join(shop, '.verbo/rooms/time'), { recursive: true });
  writeFileSync(join(shop, '.verbo/rooms/time/room.md'), '---\nname: Time\n---\n');
  mkdirSync(join(shop, '.verbo/people'));
  writeFileSync(join(shop, '.verbo/people/ana.yaml'), ANA);
  const disk = new FaultyMock(new FsAdapter('/'), faults(api));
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
  test('[PJPRMS-BUS-U01] a folder of the context becomes the primary: the structure moves to it with every trigger off, its verbo.yaml lists the other folders with the old primary, the old one points to it, and it is the project open here', async () => {
    const w = world();
    expect(await w.promote.execute(w.shop, `${w.api}/src`)).toStrictEqual({
      ok: true,
      value: w.api,
    });
    expect(verbo(w.api)).toBe(
      'version: 1\nname: Loja\nfolders:\n  - remote: git@github.com:ana/web.git\n    name: web\n  - remote: git@github.com:ana/loja.git\n    name: loja\n',
    );
    expect(verbo(w.shop)).toBe(
      'version: 1\nname: Loja\nbase: main\ncontext: git@github.com:ana/api.git\n',
    );
    expect(existsSync(join(w.api, '.verbo/agents/vega/agent.md'))).toBe(true);
    expect(readFileSync(join(w.api, '.verbo/people/ana.yaml'), 'utf8')).toBe(
      'version: 1\nruntimes:\n  vega:\n    provider: codex\n    model: gpt-5.5\n    reasoningEffort: high\n    approvalPolicy: on-request\n    sandbox: workspace-write\n',
    );
    expect(existsSync(join(w.shop, '.verbo/agents'))).toBe(false);
    expect(existsSync(join(w.shop, '.verbo/people'))).toBe(false);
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

  test('[PJPRMS-BUS-U03] a folder whose .verbo already has agents or any configuration of its own is refused, and the structure stays where it is', async () => {
    const w = world();
    mkdirSync(join(w.api, '.verbo/agents/lira'), { recursive: true });
    mkdirSync(join(w.api, '.verbo/rooms'));
    writeFileSync(join(w.api, '.verbo/agents/lira/agent.md'), '---\nname: Lira\n---\n');
    writeFileSync(join(w.api, '.verbo/sandbox.yaml'), 'version: 1\n');
    writeFileSync(join(w.api, '.verbo/verbo.yaml'), 'version: 1\nname: api\nbase: develop\n');
    expect(await w.promote.execute(w.shop, w.api)).toStrictEqual({
      ok: false,
      error: {
        code: 'verbo-configured',
        message: `A .verbo de ${w.api} já tem configuração do Verbo (agents, sandbox.yaml, base no verbo.yaml): o principal só passa para um repositório sem agentes nem configuração própria.`,
      },
    });
    expect(verbo(w.shop)).toBe(CONTEXT);
    expect(existsSync(join(w.shop, '.verbo/agents/vega/agent.md'))).toBe(true);
    expect(existsSync(join(w.api, '.verbo/people'))).toBe(false);
  });

  test('[PJPRMS-BUS-U09] a person file that cannot be read stops the switch (no trigger could be left on), and nothing changes', async () => {
    const w = world();
    writeFileSync(join(w.shop, '.verbo/people/bia.yaml'), 'version: 1\nruntimes: muitos\n');
    const promoted = await w.promote.execute(w.shop, w.api);
    expect(promoted.ok).toBe(false);
    expect(
      ['agents', 'rooms', 'people'].map((name) => existsSync(join(w.api, '.verbo', name))),
    ).toStrictEqual([false, false, false]);
    expect(verbo(w.api)).toBe('version: 1\nname: api\n');
    expect(readFileSync(join(w.shop, '.verbo/people/ana.yaml'), 'utf8')).toBe(ANA);
    expect(verbo(w.shop)).toBe(CONTEXT);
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
    expect(verbo(w.api)).toBe('version: 1\nname: api\n');
  });

  test('[PJPRMS-BUS-U05] a copy that fails halfway leaves the new primary as it was and the old one intact', async () => {
    const w = world(CONTEXT, (api) => ({
      [`${verboFolderOf(api)}/rooms`]: { code: 'io', message: 'disco cheio' },
    }));
    expect(await w.promote.execute(w.shop, w.api)).toStrictEqual({
      ok: false,
      error: { code: 'io', message: 'disco cheio' },
    });
    expect(existsSync(join(w.api, '.verbo/agents'))).toBe(false);
    expect(verbo(w.api)).toBe('version: 1\nname: api\n');
    expect(verbo(w.shop)).toBe(CONTEXT);
    expect(readFileSync(join(w.shop, '.verbo/agents/vega/agent.md'), 'utf8')).toBe(
      '---\nname: Vega\n---\n',
    );
    expect(existsSync(join(w.shop, '.verbo/rooms/time/room.md'))).toBe(true);
    expect(w.opened.all()).toStrictEqual({ ok: true, value: [w.shop] });
  });

  test('[PJPRMS-BUS-U06] when the old primary cannot point to the new one, the new one gets its own verbo.yaml back, loses the copy, and the old one keeps everything', async () => {
    const w = world();
    chmodSync(join(w.shop, '.verbo'), 0o555);
    const promoted = await w.promote.execute(w.shop, w.api);
    chmodSync(join(w.shop, '.verbo'), 0o755);
    expect(promoted.ok).toBe(false);
    expect(verbo(w.api)).toBe('version: 1\nname: api\n');
    expect(
      ['agents', 'rooms'].map((name) => existsSync(join(w.api, '.verbo', name))),
    ).toStrictEqual([false, false]);
    expect(verbo(w.shop)).toBe(CONTEXT);
    expect(existsSync(join(w.shop, '.verbo/agents/vega/agent.md'))).toBe(true);
    expect(existsSync(join(w.shop, '.verbo/rooms/time/room.md'))).toBe(true);
    expect(w.opened.all()).toStrictEqual({ ok: true, value: [w.shop] });
  });

  test('[PJPRMS-BUS-U07] a new primary without a verbo.yaml of its own loses the one written for it when the switch fails', async () => {
    const w = world();
    rmSync(join(w.api, '.verbo/verbo.yaml'));
    chmodSync(join(w.shop, '.verbo'), 0o555);
    const promoted = await w.promote.execute(w.shop, w.api);
    chmodSync(join(w.shop, '.verbo'), 0o755);
    expect(promoted.ok).toBe(false);
    expect(existsSync(join(w.api, '.verbo/verbo.yaml'))).toBe(false);
    expect(verbo(w.shop)).toBe(CONTEXT);
  });

  test('[PJPRMS-BUS-U08] a worktree of a folder is refused as the new primary, and nothing changes', async () => {
    const w = world();
    const copy = join(folder(), 'api-login');
    await w.git.addWorktree(w.api, copy, { from: 'main', branch: null });
    expect(await w.promote.execute(w.shop, copy)).toStrictEqual({
      ok: false,
      error: {
        code: 'worktree',
        message: `${copy} é uma worktree de ${w.api}: o principal precisa ser o clone, não uma cópia que pode sumir.`,
      },
    });
    expect(verbo(w.shop)).toBe(CONTEXT);
    expect(existsSync(join(w.shop, '.verbo/agents/vega/agent.md'))).toBe(true);
  });
});
