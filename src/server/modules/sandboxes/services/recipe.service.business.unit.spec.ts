import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { RecipesRepository } from '../repositories/recipes.repository';
import { RecipeService } from './recipe.service';
import { SuggestService } from './suggest.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-recipe-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function service(disk: DocumentsProvider = new FsAdapter('/')): RecipeService {
  return new RecipeService(new RecipesRepository(disk), new SuggestService(disk));
}

/** Um projeto npm com a `.verbo`. */
function project(): string {
  const dir = folder();
  mkdirSync(join(dir, '.verbo'));
  writeFileSync(join(dir, 'package.json'), '{"scripts": {"start": "node ."}}');
  return dir;
}

describe('RecipeService', () => {
  test('[RECI2-BUS-U01] without a recipe, the text is null and the suggestion comes from the repository', () => {
    const dir = project();
    expect(service().execute(dir)).toStrictEqual({
      ok: true,
      value: { text: null, suggested: new SuggestService(new FsAdapter('/')).execute(dir) },
    });
  });

  test('[RECI2-BUS-U02] the recipe text comes as the person wrote it, with the suggestion beside it', () => {
    const dir = project();
    writeFileSync(join(dir, '.verbo/sandbox.yaml'), '# meu\nversion: 1\n');
    expect(service().execute(dir)).toStrictEqual({
      ok: true,
      value: {
        text: '# meu\nversion: 1\n',
        suggested: new SuggestService(new FsAdapter('/')).execute(dir),
      },
    });
  });

  test('[RECI2-BUS-U03] a recipe that cannot be read passes the error on', () => {
    const dir = project();
    const path = `${dir.slice(1)}/.verbo/sandbox.yaml`;
    const error = { code: 'io-failed', message: `${path}: sem permissão` };
    expect(
      service(new FaultyMock(new FsAdapter('/'), { [path]: error })).execute(dir),
    ).toStrictEqual({ ok: false, error });
  });
});
