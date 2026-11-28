import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RunsRepository } from '../repositories/runs.repository';
import { CopyService } from './copy.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-copy-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function world() {
  const project = folder();
  const path = folder();
  const runs = new RunsRepository();
  const record: SandboxRecord = {
    id: 'loja-t1',
    project,
    name: 'Loja',
    path,
    from: 'main',
    branch: null,
    ports: { API_PORT: 20000 },
    open: 'API_PORT',
    prepared: false,
    created: '2026-11-26T12:00:00.000Z',
  };
  return { project, path, runs, record, copy: new CopyService(new FsAdapter('/'), runs) };
}

describe('CopyService', () => {
  test('[COPY-BUS-U01] copies the files out of git with the variables of the sandbox in place', () => {
    const { project, path, runs, record, copy } = world();
    writeFileSync(
      join(project, '.env'),
      'API_PORT=${API_PORT}\nURL=http://localhost:$API_PORT\nHOME=$HOME\n',
    );
    mkdirSync(join(project, 'web'));
    writeFileSync(join(project, 'web/.env'), 'NAME=${SANDBOX_NAME}\n');
    copy.execute(record, ['.env', 'web/.env'], { API_PORT: '20000', SANDBOX_NAME: 'Loja' }, {});
    expect(readFileSync(join(path, '.env'), 'utf8')).toBe(
      'API_PORT=20000\nURL=http://localhost:20000\nHOME=$HOME\n',
    );
    expect(readFileSync(join(path, 'web/.env'), 'utf8')).toBe('NAME=Loja\n');
    expect(runs.log('loja-t1')).toBe('▸ .env copiado\n▸ web/.env copiado\n');
  });

  test('[COPY-BUS-U02] a file that is missing is told in the output, and the others still go', () => {
    const { project, path, runs, record, copy } = world();
    writeFileSync(join(project, '.env'), 'A=1\n');
    copy.execute(record, ['.env.local', '.env'], {}, {});
    expect(existsSync(join(path, '.env.local'))).toBe(false);
    expect(readFileSync(join(path, '.env'), 'utf8')).toBe('A=1\n');
    expect(runs.log('loja-t1')).toBe(
      `▸ .env.local não copiado: ${project.slice(1)}/.env.local não existe.\n▸ .env copiado\n`,
    );
  });

  test('[COPY-BUS-U03] nothing to copy writes nothing', () => {
    const { runs, record, copy } = world();
    copy.execute(record, [], { API_PORT: '20000' }, {});
    expect(runs.log('loja-t1')).toBe('');
  });

  test('[COPY-BUS-U04] the usual ports become the ports of the sandbox, after the variables are filled', () => {
    const { project, path, runs, record, copy } = world();
    writeFileSync(
      join(project, '.env'),
      'PORT=3333\nDATABASE_URL=postgres://localhost:5432/app\nAPI=http://localhost:${API_PORT}\nRETRIES=5432\n',
    );
    copy.execute(record, ['.env'], { API_PORT: '3333' }, { 3333: 20000, 5432: 20001 });
    expect(readFileSync(join(path, '.env'), 'utf8')).toBe(
      'PORT=20000\nDATABASE_URL=postgres://localhost:20001/app\nAPI=http://localhost:20000\nRETRIES=5432\n',
    );
    expect(runs.log('loja-t1')).toBe('▸ .env copiado\n');
  });

  test('[COPY-BUS-U05] in the project folder itself the files stay as they are, and the variables the ports changed come back for the environment', () => {
    const { project, runs, record, copy } = world();
    writeFileSync(
      join(project, '.env'),
      'API_URL=http://localhost:6060/v1\nDB=postgres://localhost:5432/loja\nNAME=loja-web\n',
    );
    const inPlace = { ...record, path: project };
    expect(
      copy.execute(inPlace, ['.env', 'sumiu.env'], {}, { 6060: 20000, 5432: 20001 }),
    ).toStrictEqual({
      API_URL: 'http://localhost:20000/v1',
      DB: 'postgres://localhost:20001/loja',
    });
    expect(readFileSync(join(project, '.env'), 'utf8')).toBe(
      'API_URL=http://localhost:6060/v1\nDB=postgres://localhost:5432/loja\nNAME=loja-web\n',
    );
    expect(runs.log('loja-t1').split('\n')[0]).toBe('▸ .env no ambiente');
  });
});
