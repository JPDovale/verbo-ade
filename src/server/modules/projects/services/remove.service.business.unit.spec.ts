import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { OpenedRepository } from '../repositories/opened.repository';
import { RemoveService } from './remove.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-projects-remove-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('RemoveService', () => {
  test('[PJREMS-BUS-U01] closes the project and leaves its .verbo as it is', () => {
    const repo = folder();
    mkdirSync(join(repo, '.verbo'));
    writeFileSync(join(repo, '.verbo/verbo.yaml'), 'version: 1\nname: Loja\n');
    const opened = new OpenedRepository(new FsAdapter(folder()));
    opened.add(repo);
    expect(new RemoveService(opened).execute(repo)).toStrictEqual({ ok: true, value: repo });
    expect(opened.all()).toStrictEqual({ ok: true, value: [] });
    expect(existsSync(join(repo, '.verbo/verbo.yaml'))).toBe(true);
  });
});
