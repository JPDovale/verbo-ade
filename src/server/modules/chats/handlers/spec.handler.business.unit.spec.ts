import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { SpecsRepository } from '../repositories/specs.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { SpecService } from '../services/spec.service';
import { SpecHandler } from './spec.handler';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-spec-business-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const RUNTIME = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'medium' as const,
  permissionMode: 'auto' as const,
  allowedTools: [],
  disallowedTools: [],
};

const AT = '2026-12-03T10:00:00.000Z';
const FIRST = { version: 1, at: AT, chat: 'deneb', agent: 'deneb' };

/** O orquestrador `polaris`, o especificador `deneb` chamado por ele e uma versão da spec. */
function world() {
  const dir = root();
  const transcripts = new TranscriptsRepository(new FsAdapter(dir));
  const base = { title: '', runtime: RUNTIME, createdAt: AT, project: '/repos/loja' };
  transcripts.save({ ...base, id: 'polaris', subject: { kind: 'agent', slug: 'polaris' } });
  transcripts.save({
    ...base,
    id: 'deneb',
    subject: { kind: 'agent', slug: 'deneb' },
    parent: 'polaris',
  });
  const specs = new SpecsRepository(new FsAdapter(dir));
  specs.save('polaris', '# Spec', FIRST);
  return {
    handler: new SpecHandler(new SpecService(transcripts, specs)),
    path: join(dir, 'chats/polaris/spec.md'),
  };
}

describe('SpecHandler (business)', () => {
  test('[SPEC0-BUS-U01] the spec of the execution comes to any agent of it', async () => {
    const w = world();
    expect(await dispatch(w.handler, { id: 'deneb' })).toStrictEqual({
      ok: true,
      value: { root: 'polaris', path: w.path, version: 1, text: '# Spec', versions: [FIRST] },
    });
  });

  test('[SPEC0-BUS-U02] a version that is not there is an error', async () => {
    expect(await dispatch(world().handler, { id: 'deneb', version: 2 })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'A spec desta execução não tem a versão 2.' },
    });
  });
});
