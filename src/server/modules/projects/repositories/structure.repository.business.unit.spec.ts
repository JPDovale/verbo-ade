import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { verboFolderOf } from '../../../../shared/kernel/place';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { StructureRepository } from './structure.repository';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/**
 * Dois repositórios: a Loja, com agentes, salas e o arquivo de uma pessoa, e a API, só com o dela.
 * Com um erro em `broken`, a pasta das pessoas da API falha com ele.
 */
function world(broken: readonly AppError[] = []) {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-structure-'));
  roots.push(dir);
  const shop = join(dir, 'loja');
  const api = join(dir, 'api');
  mkdirSync(join(shop, '.verbo/agents/vega'), { recursive: true });
  mkdirSync(join(shop, '.verbo/rooms/time'), { recursive: true });
  mkdirSync(join(shop, '.verbo/people'), { recursive: true });
  mkdirSync(join(api, '.verbo'), { recursive: true });
  writeFileSync(join(shop, '.verbo/agents/vega/agent.md'), '---\nname: Vega\n---\nRevisa.\n');
  writeFileSync(join(shop, '.verbo/rooms/time/room.md'), '---\nname: Time\n---\n');
  writeFileSync(join(shop, '.verbo/people/ana.yaml'), 'version: 1\n');
  writeFileSync(join(shop, '.verbo/sandbox.yaml'), 'version: 1\n');
  writeFileSync(join(api, '.verbo/sandbox.yaml'), 'version: 2\n');
  const disk = new FaultyMock(
    new FsAdapter('/'),
    // O erro dado (se algum) fica na pasta das pessoas da API.
    Object.fromEntries(broken.map((error) => [`${verboFolderOf(api)}/people`, error])),
  );
  return { shop, api, structure: new StructureRepository(disk) };
}

describe('StructureRepository', () => {
  test('[PJSTRR-BUS-U01] tells which folders of the structure already have something', () => {
    const w = world();
    expect(w.structure.occupied(w.shop)).toStrictEqual({
      ok: true,
      value: ['agents', 'rooms', 'people'],
    });
    expect(w.structure.occupied(w.api)).toStrictEqual({ ok: true, value: [] });
  });

  test('[PJSTRR-BUS-U02] copies agents, rooms and people to the other .verbo without touching the source, and each sandbox.yaml stays with its repository', () => {
    const w = world();
    expect(w.structure.copy(w.shop, w.api)).toStrictEqual({
      ok: true,
      value: ['agents', 'rooms', 'people'],
    });
    expect(readFileSync(join(w.api, '.verbo/agents/vega/agent.md'), 'utf8')).toBe(
      '---\nname: Vega\n---\nRevisa.\n',
    );
    expect(readFileSync(join(w.api, '.verbo/rooms/time/room.md'), 'utf8')).toBe(
      '---\nname: Time\n---\n',
    );
    expect(readFileSync(join(w.api, '.verbo/people/ana.yaml'), 'utf8')).toBe('version: 1\n');
    expect(readFileSync(join(w.shop, '.verbo/agents/vega/agent.md'), 'utf8')).toBe(
      '---\nname: Vega\n---\nRevisa.\n',
    );
    expect(readFileSync(join(w.shop, '.verbo/sandbox.yaml'), 'utf8')).toBe('version: 1\n');
    expect(readFileSync(join(w.api, '.verbo/sandbox.yaml'), 'utf8')).toBe('version: 2\n');
  });

  test('[PJSTRR-BUS-U03] keeps the modes, the links and the empty folders of the copy', () => {
    const w = world();
    mkdirSync(join(w.shop, '.verbo/agents/vega/scripts'));
    mkdirSync(join(w.shop, '.verbo/agents/vega/empty'));
    writeFileSync(join(w.shop, '.verbo/agents/vega/scripts/run.sh'), 'echo ok\n', { mode: 0o755 });
    symlinkSync('scripts/run.sh', join(w.shop, '.verbo/agents/vega/run'));
    w.structure.copy(w.shop, w.api);
    expect(statSync(join(w.api, '.verbo/agents/vega/scripts/run.sh')).mode & 0o777).toBe(0o755);
    expect(readlinkSync(join(w.api, '.verbo/agents/vega/run'))).toBe('scripts/run.sh');
    expect(existsSync(join(w.api, '.verbo/agents/vega/empty'))).toBe(true);
  });

  test('[PJSTRR-BUS-U04] an empty folder of the structure in the destination gives way to the copy', () => {
    const w = world();
    mkdirSync(join(w.api, '.verbo/agents'));
    expect(w.structure.copy(w.shop, w.api).ok).toBe(true);
    expect(existsSync(join(w.api, '.verbo/agents/vega/agent.md'))).toBe(true);
  });

  test('[PJSTRR-BUS-U05] a copy that fails takes back what it already copied, and the source stays', () => {
    const w = world([{ code: 'io', message: 'disco cheio' }]);
    expect(w.structure.copy(w.shop, w.api)).toStrictEqual({
      ok: false,
      error: { code: 'io', message: 'disco cheio' },
    });
    expect(
      ['agents', 'rooms'].map((name) => existsSync(join(w.api, '.verbo', name))),
    ).toStrictEqual([false, false]);
    expect(existsSync(join(w.shop, '.verbo/rooms/time/room.md'))).toBe(true);
  });

  test('[PJSTRR-BUS-U06] discards the given folders of the structure', () => {
    const w = world();
    expect(w.structure.discard(w.shop, ['agents', 'rooms'])).toStrictEqual({
      ok: true,
      value: ['agents', 'rooms'],
    });
    expect(
      ['agents', 'rooms', 'people'].map((name) => existsSync(join(w.shop, '.verbo', name))),
    ).toStrictEqual([false, false, true]);
  });

  test('[PJSTRR-BUS-U07] tells what the .verbo has besides the manifest, skipping empty folders', () => {
    const w = world();
    writeFileSync(join(w.shop, '.verbo/verbo.yaml'), 'version: 1\nname: Loja\n');
    mkdirSync(join(w.shop, '.verbo/triggers'));
    expect(w.structure.configured(w.shop)).toStrictEqual({
      ok: true,
      value: ['agents', 'people', 'rooms', 'sandbox.yaml'],
    });
    rmSync(join(w.api, '.verbo/sandbox.yaml'));
    writeFileSync(join(w.api, '.verbo/verbo.yaml'), 'version: 1\nname: api\n');
    expect(w.structure.configured(w.api)).toStrictEqual({ ok: true, value: [] });
  });

  test('[PJSTRR-BUS-U08] disarming takes the triggers out of every person file and keeps the rest', () => {
    const w = world();
    writeFileSync(join(w.shop, '.verbo/people/ana.yaml'), 'version: 1\nruntimes: {}\n');
    writeFileSync(
      join(w.shop, '.verbo/people/bia.yaml'),
      'version: 1\nruntimes: {}\ntriggers:\n  - revisao\n  - varredura\n',
    );
    expect(w.structure.disarm(w.shop)).toStrictEqual({ ok: true, value: ['bia.yaml'] });
    expect(readFileSync(join(w.shop, '.verbo/people/bia.yaml'), 'utf8')).toBe(
      'version: 1\nruntimes: {}\n',
    );
    expect(readFileSync(join(w.shop, '.verbo/people/ana.yaml'), 'utf8')).toBe(
      'version: 1\nruntimes: {}\n',
    );
  });
});
