import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordsRepository } from '../repositories/records.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { LogService } from './log.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-log-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function world() {
  const records = new RecordsRepository(new FsAdapter(folder()));
  const runs = new RunsRepository();
  records.put({
    id: 'loja-t1',
    project: '/repos/loja',
    name: 'Loja',
    path: '/sandboxes/loja-t1',
    from: 'main',
    branch: null,
    ports: {},
    open: null,
    prepared: false,
    created: '2026-11-26T12:00:00.000Z',
  });
  return { runs, log: new LogService(records, runs) };
}

describe('LogService', () => {
  test('[LOG0-BUS-U01] the output of a sandbox is what its application wrote', () => {
    const { runs, log } = world();
    runs.append('loja-t1', '▸ pnpm dev\nescutando na 20000\n');
    expect(log.execute('loja-t1')).toStrictEqual({
      ok: true,
      value: { text: '▸ pnpm dev\nescutando na 20000\n', start: 0, next: 30 },
    });
  });

  test('[LOG0-BUS-U02] a sandbox that never ran has an empty output', () => {
    const { log } = world();
    expect(log.execute('loja-t1')).toStrictEqual({
      ok: true,
      value: { text: '', start: 0, next: 0 },
    });
  });

  test('[LOG0-BUS-U03] an unknown sandbox is refused', () => {
    const { runs, log } = world();
    runs.append('fantasma', 'saída\n');
    expect(log.execute('fantasma')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'O sandbox fantasma não existe.' },
    });
  });

  test('[LOG0-BUS-U04] colored, the output comes as a terminal shows it', () => {
    const { runs, log } = world();
    const green = `${String.fromCharCode(27)}[32mok${String.fromCharCode(27)}[0m`;
    runs.append('loja-t1', green);
    expect([log.execute('loja-t1'), log.execute('loja-t1', true)]).toStrictEqual([
      { ok: true, value: { text: 'ok', start: 0, next: 2 } },
      { ok: true, value: { text: green, start: 0, next: green.length } },
    ]);
  });

  test('[LOG0-BUS-U05] with a cursor, only what the application wrote after it', () => {
    const { runs, log } = world();
    runs.append('loja-t1', 'um\n');
    runs.append('loja-t1', 'dois\n');
    expect(log.execute('loja-t1', false, 3)).toStrictEqual({
      ok: true,
      value: { text: 'dois\n', start: 3, next: 8 },
    });
  });
});
