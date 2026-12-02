import { z } from 'zod';
import { describe, expect, test } from 'vitest';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import { ToolboxService } from './toolbox.service';

/** Uma ferramenta que só tem nome. */
function tool(name: string): AppTool {
  return { name, description: name, input: z.object({}), start: () => Promise.resolve(name) };
}

const CHAT: Chat = {
  id: 'pessoa',
  title: '',
  createdAt: '2026-12-01T10:00:00.000Z',
  project: '/repos/loja',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
};

describe('ToolboxService', () => {
  test('[SBTBXS-BUS-U01] gives the sandbox tools of the chat, then the ones of its containers and then the one to create a worktree', () => {
    const seen: string[] = [];
    const box = new ToolboxService(
      {
        execute: (chat) => {
          seen.push(chat.id);
          return [tool('sandbox_start'), tool('sandbox_stop')];
        },
      },
      { execute: () => [tool('sandbox_stop_services')] },
      { execute: () => [tool('create_worktree')] },
    );
    expect(box.execute(CHAT).map(({ name }) => name)).toStrictEqual([
      'sandbox_start',
      'sandbox_stop',
      'sandbox_stop_services',
      'create_worktree',
    ]);
    expect(seen).toStrictEqual(['pessoa']);
  });
});
