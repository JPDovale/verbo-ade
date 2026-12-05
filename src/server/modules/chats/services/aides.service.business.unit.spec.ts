import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import { fail, ok } from '../../../../shared/kernel/result';
import type { AppTool, Chat, Launch } from '../../../../shared/schemas/chat.schema';
import { AidesService } from './aides.service';

const CHAT: Chat = {
  id: 'pessoa',
  title: '',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
  createdAt: '2026-12-01T22:00:00.000Z',
};

const refusing: Launch = () => Promise.resolve(fail({ code: 'busy', message: 'Ocupado.' }));

/** Uma ferramenta do app, pelo nome. */
function tool(name: string): AppTool {
  return { name, description: name, input: z.object({}), start: () => Promise.resolve('') };
}

const RESUME = { execute: () => ok(tool('continue_agent')) };
const HELPERS = { execute: () => ok(tool('run_subagents')) };
const NONE = { execute: () => ok(null) };
const BROKEN = { execute: () => fail({ code: 'io', message: 'Disco ilegível.' }) };

/** Os nomes das ferramentas que o chat ganha. */
function names(aides: AidesService): false | string[] {
  const tools = aides.execute(CHAT, refusing);
  return tools.ok && tools.value.map((one) => one.name);
}

describe('AidesService', () => {
  test('[AIDES-BUS-U01] the chat takes continue_agent and run_subagents, each when it is given', () => {
    expect(names(new AidesService(RESUME, HELPERS))).toStrictEqual([
      'continue_agent',
      'run_subagents',
    ]);
    expect(names(new AidesService(NONE, HELPERS))).toStrictEqual(['run_subagents']);
    expect(names(new AidesService(RESUME, NONE))).toStrictEqual(['continue_agent']);
    expect(names(new AidesService(NONE, NONE))).toStrictEqual([]);
  });

  test('[AIDES-BUS-U02] what keeps either tool from being given comes back', () => {
    const error = { ok: false, error: { code: 'io', message: 'Disco ilegível.' } };
    expect(new AidesService(BROKEN, HELPERS).execute(CHAT, refusing)).toStrictEqual(error);
    expect(new AidesService(RESUME, BROKEN).execute(CHAT, refusing)).toStrictEqual(error);
  });

  test('[AIDES-BUS-U03] the chat also takes request_approval when it is given, after the others', () => {
    const approvals = { execute: () => [tool('request_approval')] };
    expect(names(new AidesService(RESUME, HELPERS, approvals))).toStrictEqual([
      'continue_agent',
      'run_subagents',
      'request_approval',
    ]);
    expect(names(new AidesService(NONE, NONE, { execute: () => [] }))).toStrictEqual([]);
  });
});
