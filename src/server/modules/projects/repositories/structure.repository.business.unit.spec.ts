import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { StructureRepository } from './structure.repository';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Dois repositórios: a Loja, com agentes, salas e o arquivo de uma pessoa, e a API, só com o dela. */
function world() {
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
  return { shop, api, structure: new StructureRepository(new FsAdapter('/')) };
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

  test('[PJSTRR-BUS-U02] moves agents, rooms and people to the other .verbo, and each sandbox.yaml stays with its repository', () => {
    const w = world();
    expect(w.structure.move(w.shop, w.api)).toStrictEqual({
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
    expect(
      ['agents', 'rooms', 'people'].map((name) => existsSync(join(w.shop, '.verbo', name))),
    ).toStrictEqual([false, false, false]);
    expect(readFileSync(join(w.shop, '.verbo/sandbox.yaml'), 'utf8')).toBe('version: 1\n');
    expect(readFileSync(join(w.api, '.verbo/sandbox.yaml'), 'utf8')).toBe('version: 2\n');
  });
});
