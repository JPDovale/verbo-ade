import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as GithubMock } from '../../../shared/providers/github/mocks/scripted.mock';
import { RelayRepository } from '../../browser/repositories/relay.repository';
import { DriveService } from '../../browser/services/drive.service';
import { ToolsService as BrowserToolsService } from '../../browser/services/tools.service';
import { AccountsRepository } from '../../github/repositories/accounts.repository';
import { ToolsService as GithubToolsService } from '../../github/services/tools.service';
import { BenchService } from './bench.service';

const CHAT: Chat = {
  id: 'livre',
  title: '',
  runtime: {
    provider: 'claude-code',
    model: 'claude-sonnet-5-5',
    effort: 'medium',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
  createdAt: '2026-11-28T12:00:00.000Z',
};

function bench(relay: RelayRepository): BenchService {
  return new BenchService(
    new GithubToolsService(
      new AccountsRepository(new FsAdapter(join(tmpdir(), 'verbo-sem-github'))),
      new GithubMock(),
    ),
    new BrowserToolsService(relay, new DriveService(relay, new FixedMock())),
  );
}

describe('BenchService', () => {
  test('[BENCH-BUS-U01] a chat outside a project, with no interface open, takes nothing from the bench', () => {
    expect(bench(new RelayRepository(new FixedMock())).execute(CHAT)).toStrictEqual([]);
  });

  test('[BENCH-BUS-U02] with an interface offering the browser, the chat takes the browser tools', () => {
    const relay = new RelayRepository(new FixedMock());
    void relay.next('ui-1', 25_000);
    const names = bench(relay)
      .execute(CHAT)
      .map((tool) => tool.name);
    expect(names.length).toBe(11);
    expect(names[0]).toBe('browser_tabs');
  });
});
