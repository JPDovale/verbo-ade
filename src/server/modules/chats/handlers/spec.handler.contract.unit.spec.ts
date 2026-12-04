import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { chatsContract } from '../../../../shared/contracts/chats.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { SpecsRepository } from '../repositories/specs.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { SpecService } from '../services/spec.service';
import { SpecHandler } from './spec.handler';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-spec-contract-'));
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

describe('SpecHandler (contract)', () => {
  test('[SPEC0-CTR-U01] serves the spec operation of the chats contract', () => {
    expect(world().handler.contract).toBe(chatsContract.spec);
  });

  test('[SPEC0-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const w = world();
    const answer = await dispatch(w.handler, { id: 'polaris', version: 1 });
    expect(answer).toStrictEqual({
      ok: true,
      value: chatsContract.spec.output.parse({
        root: 'polaris',
        path: w.path,
        version: 1,
        text: '# Spec',
        versions: [FIRST],
      }),
    });
  });
});
