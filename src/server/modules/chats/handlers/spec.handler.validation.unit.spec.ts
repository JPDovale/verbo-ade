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
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-spec-validation-'));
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

describe('SpecHandler (validation)', () => {
  test('[SPEC0-VAL-U01] refuses a version below 1', async () => {
    expect(await dispatch(world().handler, { id: 'deneb', version: 0 })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'version: Too small: expected number to be >=1' },
    });
  });

  test('[SPEC0-VAL-U02] refuses a field the contract does not have', async () => {
    expect(await dispatch(world().handler, { id: 'deneb', all: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "all"' },
    });
  });
});
