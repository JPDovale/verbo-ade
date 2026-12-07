import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { DockerCliAdapter } from '../../../shared/providers/containers/adapters/docker-cli.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { DiscardService } from './discard.service';

const roots: string[] = [];

/** O PATH do processo, de volta ao fim de cada caso (um caso põe um `docker` de mentira à frente). */
const PATH = process.env.PATH;

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-discard-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  process.env.PATH = PATH;
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um repositório com a worktree de um sandbox já feita, na pasta dos sandboxes. */
async function world() {
  const repo = folder();
  const copies = folder();
  const path = join(copies, 'loja-t1');
  mkdirSync(path);
  const git = new FixedMock([repo], 'Ana Souza', { all: ['main'], current: 'main' });
  await git.addWorktree(repo, path, { from: 'main', branch: null });
  const record: SandboxRecord = {
    id: 'loja-t1',
    project: repo,
    name: 'Loja',
    path,
    from: 'main',
    branch: null,
    ports: {},
    open: null,
    prepared: false,
    created: '2026-11-26T12:00:00.000Z',
  };
  return { git, copies, path, record };
}

describe('DiscardService', () => {
  test('[DISCAR-BUS-U01] the worktree leaves the repository and the folder is gone', async () => {
    const { git, copies, path, record } = await world();
    const docker = new RecordedDocker();
    expect(
      await new DiscardService(git, new FsAdapter(copies), docker).execute(record),
    ).toStrictEqual({
      ok: true,
      value: path,
    });
    expect(git.worktrees).toStrictEqual([]);
    expect(existsSync(path)).toBe(false);
    expect(docker.downed).toStrictEqual([`${path}.docker`]);
  });

  test('[DISCAR-BUS-U02] a folder that cannot be removed passes the error on', async () => {
    const { git, copies, path, record } = await world();
    const error = { code: 'io-failed', message: 'loja-t1: ocupado' };
    const folders = new FaultyMock(new FsAdapter(copies), { 'loja-t1': error });
    expect(
      await new DiscardService(git, folders, new RecordedDocker()).execute(record),
    ).toStrictEqual({ ok: false, error });
    expect(existsSync(path)).toBe(true);
  });

  test('[DISCAR-BUS-U03] the docker folder of the sandbox, beside the copy, is gone too', async () => {
    const { git, copies, path, record } = await world();
    mkdirSync(`${path}.docker`);
    writeFileSync(`${path}.docker/projects`, 'loja-loja-t1\n');
    expect(
      await new DiscardService(git, new FsAdapter(copies), new RecordedDocker()).execute(record),
    ).toStrictEqual({ ok: true, value: path });
    expect(existsSync(`${path}.docker`)).toBe(false);
  });

  test('[DISCAR-BUS-U04] a docker folder that cannot be removed passes the error on, after the copy is gone', async () => {
    const { git, copies, path, record } = await world();
    mkdirSync(`${path}.docker`);
    const error = { code: 'io-failed', message: 'loja-t1.docker: ocupado' };
    const folders = new FaultyMock(new FsAdapter(copies), { 'loja-t1.docker': error });
    expect(
      await new DiscardService(git, folders, new RecordedDocker()).execute(record),
    ).toStrictEqual({ ok: false, error });
    expect(existsSync(path)).toBe(false);
    expect(existsSync(`${path}.docker`)).toBe(true);
  });

  test('[DISCAR-BUS-U05] containers that cannot be brought down keep the copy, the worktree and the docker folder', async () => {
    const { git, copies, path, record } = await world();
    const fake = folder();
    writeFileSync(join(fake, 'docker'), '#!/bin/sh\nprintf boom >&2\nexit 1\n');
    chmodSync(join(fake, 'docker'), 0o755);
    process.env.PATH = `${fake}:/usr/bin:/bin`;
    mkdirSync(`${path}.docker`);
    writeFileSync(`${path}.docker/projects`, 'loja-loja-t1\n');
    expect(
      await new DiscardService(
        git,
        new FsAdapter(copies),
        new DockerCliAdapter({
          launchers: '/verbo/bin',
          runtime: 'node',
          entry: 'server.js',
          files: (root) => new FsAdapter(root),
        }),
      ).execute(record),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'docker-failed',
        message: 'docker compose -p loja-loja-t1 down --volumes --remove-orphans: boom',
      },
    });
    expect(git.worktrees).toStrictEqual([{ path, checkout: { from: 'main', branch: null } }]);
    expect(existsSync(path)).toBe(true);
    expect(existsSync(`${path}.docker`)).toBe(true);
  });

  test('[DISCAR-BUS-U06] a sandbox in the folder of who called keeps the folder and the worktree; only the docker folder goes', async () => {
    const { git, copies, record } = await world();
    const project = folder();
    const sidecar = join(copies, 'main-t2.docker');
    mkdirSync(sidecar);
    const docker = new RecordedDocker();
    const inPlace: SandboxRecord = {
      ...record,
      id: 'main-t2',
      project,
      path: project,
      sidecar,
      kind: 'sandbox',
    };
    expect(
      await new DiscardService(git, new FsAdapter(copies), docker).execute(inPlace),
    ).toStrictEqual({
      ok: true,
      value: project,
    });
    expect(existsSync(project)).toBe(true);
    expect(existsSync(sidecar)).toBe(false);
    expect(git.worktrees.length).toBe(1);
    expect(docker.downed).toStrictEqual([sidecar]);
  });
});
