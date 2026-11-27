import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { RemoveService } from './remove.service';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-remove-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const CHAT = { id: 'c1', title: 'Oi', runtime: CODEX, createdAt: 'agora' };
const BROKEN = { code: 'io-failed', message: 'sem permissão' };

function world(failures: Readonly<Record<string, typeof BROKEN>> = {}) {
  const config = root();
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  transcripts.save(CHAT);
  const links = new LinksRepository(new FaultyMock(new FsAdapter(root()), failures));
  links.link('c1', 'codex-trabalho');
  links.link('c2', 'codex-trabalho');
  const turns = new TurnsRepository();
  return { config, links, turns, remove: new RemoveService(transcripts, links, turns) };
}

describe('RemoveService', () => {
  test('[CHREMS-BUS-U01] removes the folder of the chat and its link, keeping the others', () => {
    const { config, links, remove } = world();
    expect(remove.execute('c1')).toStrictEqual({ ok: true, value: { id: 'c1' } });
    expect(existsSync(join(config, 'chats/c1'))).toBe(false);
    expect(links.all()).toStrictEqual({ ok: true, value: { c2: 'codex-trabalho' } });
  });

  test('[CHREMS-BUS-U02] a chat with a running turn is not removed', () => {
    const { config, turns, remove } = world();
    turns.start('c1');
    expect(remove.execute('c1')).toStrictEqual({
      ok: false,
      error: { code: 'busy', message: 'Interrompa o chat antes de apagá-lo.' },
    });
    expect(existsSync(join(config, 'chats/c1'))).toBe(true);
  });

  test('[CHREMS-BUS-U03] a missing chat or links that cannot be written fail', () => {
    const { remove } = world();
    const broken = world();
    const faulty = new RemoveService(
      new TranscriptsRepository(new FsAdapter(broken.config)),
      new LinksRepository(new FaultyMock(new FsAdapter(root()), { 'chats.yaml': BROKEN })),
      new TurnsRepository(),
    );
    expect(remove.execute('nada').ok).toBe(false);
    expect(faulty.execute('c1')).toStrictEqual({ ok: false, error: BROKEN });
  });
});
