import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { RetargetService } from './retarget.service';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-6-luna',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};
const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'plan' as const,
  allowedTools: [],
  disallowedTools: [],
};
const CHAT = { id: 'c1', title: 'Oi', runtime: CODEX, createdAt: 'agora', session: 'th-1' };

const AT = '2026-11-27T12:00:00.000Z';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-retarget-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function world(): {
  transcripts: TranscriptsRepository;
  links: LinksRepository;
  retarget: RetargetService;
} {
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({ id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' });
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  const transcripts = new TranscriptsRepository(new FsAdapter(root()));
  transcripts.save(CHAT);
  const links = new LinksRepository(new FsAdapter(secret));
  links.link('c1', 'codex-trabalho');
  return {
    transcripts,
    links,
    retarget: new RetargetService(transcripts, links, registry, new FixedMock(AT)),
  };
}

describe('RetargetService', () => {
  test('[CHRETS-BUS-U01] another model or effort of the same provider keeps the session, and the change is recorded', () => {
    const { transcripts, retarget } = world();
    const faster = { ...CODEX, reasoningEffort: 'low' as const };
    expect(retarget.execute({ id: 'c1', runtime: faster, connection: undefined })).toStrictEqual({
      ok: true,
      value: { ...CHAT, runtime: faster },
    });
    expect(transcripts.read('c1')).toStrictEqual({ ok: true, value: { ...CHAT, runtime: faster } });
    expect(transcripts.events({ ...CHAT, runtime: faster })).toStrictEqual({
      ok: true,
      value: [{ type: 'retarget', at: AT, from: CODEX, to: faster }],
    });
  });

  test('[CHRETS-BUS-U02] another provider, in an account of it, starts a new session, links the account and records the change', () => {
    const { transcripts, links, retarget } = world();
    const { session: _session, ...fresh } = CHAT;
    expect(
      retarget.execute({ id: 'c1', runtime: CLAUDE, connection: 'claude-casa' }),
    ).toStrictEqual({
      ok: true,
      value: { ...fresh, runtime: CLAUDE },
    });
    expect(transcripts.read('c1')).toStrictEqual({
      ok: true,
      value: { ...fresh, runtime: CLAUDE },
    });
    expect(links.find('c1')).toStrictEqual({ ok: true, value: 'claude-casa' });
    expect(transcripts.events(CHAT)).toStrictEqual({
      ok: true,
      value: [{ type: 'retarget', at: AT, from: CODEX, to: CLAUDE }],
    });
  });

  test('[CHRETS-BUS-U03] the same runtime changes nothing; an account of another provider or missing is refused', () => {
    const { transcripts, retarget } = world();
    expect(
      retarget.execute({ id: 'c1', runtime: CODEX, connection: 'codex-trabalho' }),
    ).toStrictEqual({
      ok: true,
      value: CHAT,
    });
    expect(retarget.execute({ id: 'c1', runtime: CODEX, connection: 'claude-casa' })).toStrictEqual(
      {
        ok: false,
        error: {
          code: 'provider-mismatch',
          message: 'A conta claude-casa é do claude-code, mas o chat vai rodar no codex.',
        },
      },
    );
    expect(retarget.execute({ id: 'c1', runtime: CODEX, connection: 'sumiu' }).ok).toBe(false);
    expect(retarget.execute({ id: 'nada', runtime: CODEX, connection: undefined }).ok).toBe(false);
    expect(transcripts.read('c1')).toStrictEqual({ ok: true, value: CHAT });
    expect(transcripts.events(CHAT)).toStrictEqual({ ok: true, value: [] });
  });
});
