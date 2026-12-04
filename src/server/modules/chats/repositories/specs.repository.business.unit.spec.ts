import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { SpecsRepository } from './specs.repository';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-specs-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const FIRST = { version: 1, at: '2026-12-03T10:00:00.000Z', chat: 'deneb-1', agent: 'deneb' };
const SECOND = {
  ...FIRST,
  version: 2,
  at: '2026-12-03T11:00:00.000Z',
  note: 'a triagem cortou o filtro',
};

describe('SpecsRepository', () => {
  test('[SPECS-BUS-U01] an execution without a spec has no versions', () => {
    expect(new SpecsRepository(new FsAdapter(root())).versions('polaris-1')).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test('[SPECS-BUS-U02] saves each version on its own, the current one at the stable path, and the log of who and why', () => {
    const dir = root();
    const specs = new SpecsRepository(new FsAdapter(dir));
    const path = join(dir, 'chats/polaris-1/spec.md');
    expect(specs.save('polaris-1', '# Spec 1', FIRST)).toStrictEqual({ ok: true, value: path });
    expect(specs.save('polaris-1', '# Spec 2', SECOND)).toStrictEqual({ ok: true, value: path });
    expect(readFileSync(path, 'utf8')).toBe('# Spec 2');
    expect(specs.text('polaris-1', 1)).toStrictEqual({ ok: true, value: '# Spec 1' });
    expect(specs.text('polaris-1', 2)).toStrictEqual({ ok: true, value: '# Spec 2' });
    expect(specs.versions('polaris-1')).toStrictEqual({ ok: true, value: [FIRST, SECOND] });
    expect(specs.path('polaris-1')).toStrictEqual({ ok: true, value: path });
  });

  test('[SPECS-BUS-U03] a log line that is not JSON says where it is', () => {
    const dir = root();
    mkdirSync(join(dir, 'chats/polaris-1/spec'), { recursive: true });
    writeFileSync(
      join(dir, 'chats/polaris-1/spec/versions.jsonl'),
      `${JSON.stringify(FIRST)}\n\n{quebrado\n`,
    );
    expect(new SpecsRepository(new FsAdapter(dir)).versions('polaris-1')).toStrictEqual({
      ok: false,
      error: { code: 'invalid-spec', message: 'spec/versions.jsonl, linha 3: não é JSON.' },
    });
  });

  test('[SPECS-BUS-U04] a missing version and a disk failure come back as errors', () => {
    const missing = new SpecsRepository(new FsAdapter(root())).text('polaris-1', 3);
    expect(missing).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'chats/polaris-1/spec/3.md não existe.' },
    });
    const broken = { code: 'io-failed', message: 'disco cheio' };
    const faulty = new SpecsRepository(
      new FaultyMock(new FsAdapter(root()), {
        'chats/polaris-1/spec/1.md': broken,
        'chats/polaris-1/spec/versions.jsonl': broken,
      }),
    );
    expect(faulty.save('polaris-1', '# Spec', FIRST)).toStrictEqual({ ok: false, error: broken });
    expect(faulty.versions('polaris-1')).toStrictEqual({ ok: false, error: broken });
  });

  test('[SPECS-BUS-U05] an id that would leave the chats folder is refused', () => {
    const specs = new SpecsRepository(new FsAdapter(root()));
    expect(specs.versions('../fora').ok).toBe(false);
    expect(specs.save('../fora', '# Spec', FIRST).ok).toBe(false);
  });
});
