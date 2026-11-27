import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { AccountService } from '../../connections/services/account.service';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { ResolveService } from './resolve.service';
import { RetargetService } from './retarget.service';
import { McpsRepository } from '../../connections/repositories/mcps.repository';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-resolve-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const CHAT = { id: 'c1', title: 'Oi', runtime: CODEX, createdAt: 'agora' };

function world(): {
  secret: string;
  links: LinksRepository;
  transcripts: TranscriptsRepository;
  resolve: ResolveService;
} {
  const config = root();
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({
    id: 'codex-trabalho',
    provider: 'codex',
    label: 'Trabalho',
    auth: 'subscription',
  });
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  transcripts.save(CHAT);
  const links = new LinksRepository(new FsAdapter(secret));
  const accounts = new AccountService(
    registry,
    new MemoryMock({}),
    new FsAdapter(secret),
    new McpsRepository(new MemoryMock()),
  );
  return {
    secret,
    links,
    transcripts,
    resolve: new ResolveService(
      transcripts,
      links,
      accounts,
      new RetargetService(transcripts, links, registry, new FixedMock()),
    ),
  };
}

describe('ResolveService', () => {
  test('[CHRESS-BUS-U01] the chat with the account it is linked to', () => {
    const { secret, links, resolve } = world();
    links.link('c1', 'codex-trabalho');
    expect(resolve.execute('c1')).toStrictEqual({
      ok: true,
      value: {
        chat: CHAT,
        account: {
          connection: {
            id: 'codex-trabalho',
            provider: 'codex',
            label: 'Trabalho',
            auth: 'subscription',
          },
          environment: { home: join(secret, 'connections/codex-trabalho/home'), apiKey: undefined },
          workspace: join(secret, 'connections/codex-trabalho/workspace'),
          mcp: [],
        },
      },
    });
  });

  test('[CHRESS-BUS-U02] a chat without an account on this machine asks for one of its provider', () => {
    const { resolve } = world();
    expect(resolve.execute('c1')).toStrictEqual({
      ok: false,
      error: {
        code: 'unlinked',
        message: 'O chat c1 não tem conta nesta máquina: escolha uma conta do codex.',
      },
    });
  });

  test('[CHRESS-BUS-U03] an account of another provider is refused', () => {
    const { links, resolve } = world();
    links.link('c1', 'claude-casa');
    expect(resolve.execute('c1')).toStrictEqual({
      ok: false,
      error: {
        code: 'provider-mismatch',
        message: 'O chat c1 é do codex, mas a conta claude-casa é do claude-code.',
      },
    });
  });

  test('[CHRESS-BUS-U04] a missing chat, a missing account or unreadable links fail', () => {
    const { links, resolve } = world();
    links.link('c1', 'sumiu');
    const broken = { code: 'io-failed', message: 'sem permissão' };
    const empty = new TranscriptsRepository(new FsAdapter(root()));
    const faultyLinks = new LinksRepository(
      new FaultyMock(new FsAdapter(root()), { 'chats.yaml': broken }),
    );
    const nobody = new RegistryRepository(new FsAdapter(root()));
    const unreadable = new ResolveService(
      empty,
      faultyLinks,
      new AccountService(
        nobody,
        new MemoryMock({}),
        new FsAdapter(root()),
        new McpsRepository(new MemoryMock()),
      ),
      new RetargetService(empty, faultyLinks, nobody, new FixedMock()),
    );
    expect(resolve.execute('nada').ok).toBe(false);
    expect(resolve.execute('c1').ok).toBe(false);
    expect(unreadable.execute('c1').ok).toBe(false);
  });

  test('[CHRESS-BUS-U05] with a change, the chat first runs as asked, in the account given', () => {
    const { links, transcripts, resolve } = world();
    links.link('c1', 'codex-trabalho');
    const claude = {
      provider: 'claude-code' as const,
      model: 'claude-opus-5-5',
      effort: 'high' as const,
      permissionMode: 'default' as const,
      allowedTools: [],
      disallowedTools: [],
    };
    const resolved = resolve.execute('c1', { runtime: claude, connection: 'claude-casa' });
    expect(resolved.ok).toBe(true);
    expect(transcripts.read('c1')).toStrictEqual({ ok: true, value: { ...CHAT, runtime: claude } });
    expect(links.find('c1')).toStrictEqual({ ok: true, value: 'claude-casa' });
  });

  test('[CHRESS-BUS-U06] a change the chat cannot take is the failure', () => {
    const { resolve } = world();
    expect(resolve.execute('c1', { runtime: CODEX, connection: 'claude-casa' })).toStrictEqual({
      ok: false,
      error: {
        code: 'provider-mismatch',
        message: 'A conta claude-casa é do claude-code, mas o chat vai rodar no codex.',
      },
    });
  });
});
