import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import { LineageService } from './lineage.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-tests-lineage-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O projeto `loja` (com a `.verbo`), os registros dos sandboxes e o serviço montado como no servidor. */
function world() {
  const project = join(folder(), 'loja');
  mkdirSync(join(project, '.verbo'), { recursive: true });
  const records = new RecordsRepository(new FsAdapter(folder()));
  const lineage = new LineageService(
    records,
    new ManifestsRepository(new FsAdapter('/')),
    new FixedGit([project]),
  );
  return { project, records, lineage };
}

/** Um registro de sandbox na pasta dada, saído de `from`, do tipo dado. */
function recordOf(
  project: string,
  path: string,
  from: string,
  kind: SandboxRecord['kind'],
): SandboxRecord {
  return {
    id: 'copia-t1',
    project,
    name: 'Cópia',
    path,
    from,
    branch: null,
    ports: {},
    open: null,
    prepared: false,
    created: '2026-11-26T12:00:00.000Z',
    kind,
  };
}

describe('LineageService', () => {
  test('[LINEAG-BUS-U01] a task copy or a sandbox gives the branch it came from, without origin/', async () => {
    const { project, records, lineage } = world();
    const copy = join(project, 'copias/busca');
    records.put(recordOf(project, copy, 'origin/features', 'task'));
    expect(await lineage.execute(copy)).toBe('features');
    records.put(recordOf(project, copy, 'develop', 'sandbox'));
    expect(await lineage.execute(copy)).toBe('develop');
  });

  test('[LINEAG-BUS-U02] a folder that is not a sandbox gives the base of its project', async () => {
    const { project, lineage } = world();
    writeFileSync(
      join(project, '.verbo/verbo.yaml'),
      'version: 1\nname: loja\nbase: origin/main\n',
    );
    expect(await lineage.execute(project)).toBe('main');
    expect(await lineage.execute(join(project, 'apps/web'))).toBe('main');
  });

  test('[LINEAG-BUS-U03] a test slot does not count: the base of the project does', async () => {
    const { project, records, lineage } = world();
    const slot = join(project, 'copias/vaga');
    records.put(recordOf(project, slot, 'foto-1', 'slot'));
    writeFileSync(join(project, '.verbo/verbo.yaml'), 'version: 1\nname: loja\nbase: develop\n');
    expect(await lineage.execute(slot)).toBe('develop');
  });

  test('[LINEAG-BUS-U04] no base anywhere, or a folder outside a repository, gives none', async () => {
    const { project, lineage } = world();
    expect(await lineage.execute(project)).toBe(null);
    expect(await lineage.execute(folder())).toBe(null);
  });
});
