import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/home/mocks/fixed.mock';
import { FilesRepository } from './files.repository';

const roots: string[] = [];

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-files-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const DAILY = { name: 'Revisão diária', agent: 'vega', cron: '0 9 * * 1-5', timezone: 'UTC' };
const HOURLY = {
  name: 'Varredura',
  agent: 'sirius',
  cron: '@hourly',
  timezone: 'America/Sao_Paulo',
};

const files = new FilesRepository(new FsAdapter('/'));

describe('FilesRepository', () => {
  test('[TGFILR-BUS-U01] a project without the triggers folder has no trigger', () => {
    expect(files.list(project())).toStrictEqual({ ok: true, value: { triggers: [], invalid: [] } });
  });

  test('[TGFILR-BUS-U02] a written trigger is one yaml file in the folder, read back as it was', () => {
    const dir = project();
    expect(files.write(dir, 'revisao', DAILY)).toStrictEqual({ ok: true, value: DAILY });
    expect(readFileSync(join(dir, '.verbo/triggers/revisao.yaml'), 'utf8')).toBe(
      'name: Revisão diária\nagent: vega\ncron: 0 9 * * 1-5\ntimezone: UTC\n',
    );
    expect(files.read(dir, 'revisao')).toStrictEqual({ ok: true, value: DAILY });
  });

  test('[TGFILR-BUS-U03] the list is sorted by slug and skips folders and other files', () => {
    const dir = project();
    files.write(dir, 'varredura', HOURLY);
    files.write(dir, 'revisao', DAILY);
    mkdirSync(join(dir, '.verbo/triggers/rascunhos.yaml'));
    writeFileSync(join(dir, '.verbo/triggers/notas.md'), 'nada');
    expect(files.list(dir)).toStrictEqual({
      ok: true,
      value: {
        triggers: [
          { slug: 'revisao', ...DAILY },
          { slug: 'varredura', ...HOURLY },
        ],
        invalid: [],
      },
    });
  });

  test('[TGFILR-BUS-U04] a file out of the format becomes a finding and does not hide the others', () => {
    const dir = project();
    files.write(dir, 'revisao', DAILY);
    writeFileSync(
      join(dir, '.verbo/triggers/quebrado.yaml'),
      'name: Quebrado\nagent: vega\ncron: 61 * * * *\ntimezone: UTC\n',
    );
    expect(files.list(dir)).toStrictEqual({
      ok: true,
      value: {
        triggers: [{ slug: 'revisao', ...DAILY }],
        invalid: [
          {
            project: dir,
            path: '.verbo/triggers/quebrado.yaml',
            message: '.verbo/triggers/quebrado.yaml: cron: O minuto "61" sai da faixa de 0 a 59.',
          },
        ],
      },
    });
  });

  test('[TGFILR-BUS-U05] reading a trigger that has no file is not-found', () => {
    const dir = project();
    expect(files.read(dir, 'nada')).toStrictEqual({
      ok: false,
      error: {
        code: 'not-found',
        message: `${dir.slice(1)}/.verbo/triggers/nada.yaml não existe.`,
      },
    });
  });

  test('[TGFILR-BUS-U06] removing takes the file away', () => {
    const dir = project();
    files.write(dir, 'revisao', DAILY);
    expect(files.remove(dir, 'revisao')).toStrictEqual({
      ok: true,
      value: `${dir.slice(1)}/.verbo/triggers/revisao.yaml`,
    });
    expect(existsSync(join(dir, '.verbo/triggers/revisao.yaml'))).toBe(false);
    expect(files.list(dir)).toStrictEqual({ ok: true, value: { triggers: [], invalid: [] } });
  });

  test('[TGFILR-BUS-U07] a slug that is not kebab-case is refused before touching the disk', () => {
    const dir = project();
    const refused = {
      ok: false,
      error: {
        code: 'invalid-trigger',
        message: '(raiz): Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    };
    expect(files.write(dir, '../people/ana', DAILY)).toStrictEqual(refused);
    expect(files.read(dir, '../people/ana')).toStrictEqual(refused);
    expect(files.remove(dir, '../people/ana')).toStrictEqual(refused);
    expect(existsSync(join(dir, '.verbo'))).toBe(false);
  });

  test('[TGFILR-BUS-U08] the triggers of a folder of a context are written to and read from the .verbo of its primary', () => {
    const primary = project();
    const member = project();
    const homed = new FilesRepository(
      new FsAdapter('/'),
      undefined,
      new FixedMock({ [member]: primary }),
    );
    expect(homed.write(member, 'revisao', DAILY)).toStrictEqual({ ok: true, value: DAILY });
    expect(existsSync(join(primary, '.verbo/triggers/revisao.yaml'))).toBe(true);
    expect(existsSync(join(member, '.verbo'))).toBe(false);
    expect(homed.read(member, 'revisao')).toStrictEqual({ ok: true, value: DAILY });
  });
});
