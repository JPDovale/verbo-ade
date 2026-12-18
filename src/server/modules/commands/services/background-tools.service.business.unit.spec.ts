import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { ScriptedMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { LimitsRepository } from '../../machine/repositories/limits.repository';
import { BackgroundRepository } from '../repositories/background.repository';
import { LanesRepository } from '../repositories/lanes.repository';
import { BackgroundService } from './background.service';
import { BackgroundToolsService } from './background-tools.service';
import { HaltService } from './halt.service';
import { OutputService } from './output.service';
import { StartService } from './start.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const AT = '2026-12-17T10:00:00.000Z';

/** Um chat do Claude Code no projeto `/work/loja`, com o modo de permissão e as recusas dadas. */
function claude(permissionMode: string, disallowedTools: string[] = []): Chat {
  return {
    id: 'c1',
    title: 'Loja',
    createdAt: AT,
    project: '/work/loja',
    runtime: {
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'high',
      permissionMode,
      allowedTools: [],
      disallowedTools,
    },
  };
}

/** Um chat do Codex no projeto `/work/loja`, com as aprovações e o sandbox dados. */
function codex(approvalPolicy: string, sandbox: string): Chat {
  return {
    id: 'c1',
    title: 'Loja',
    createdAt: AT,
    project: '/work/loja',
    runtime: {
      provider: 'codex',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'high',
      approvalPolicy,
      sandbox,
    },
  };
}

/** As ferramentas montadas como no servidor, com o supervisor de mentira e os dois harnesses. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-commands-tools-'));
  roots.push(dir);
  const supervisor = new ScriptedMock();
  const background = new BackgroundRepository();
  const clock = new FixedMock(AT);
  const start = new StartService(background, supervisor, new GitMock(['/work/loja']), {
    limits: new LimitsRepository(new FsAdapter(dir)),
    clock,
  });
  const harnesses = [
    new HarnessMock().descriptor,
    new HarnessMock({ harness: 'codex' }).descriptor,
  ];
  const tools = new BackgroundToolsService(
    start,
    new HaltService(background, clock),
    { output: new OutputService(background), listing: new BackgroundService(background) },
    { descriptors: harnesses },
  );
  return { supervisor, background, tools };
}

const NAMES = ['background_start', 'background_output', 'background_stop'];

/** A ferramenta do nome dado, entre as do chat. */
function tool(w: ReturnType<typeof world>, chat: Chat, name: string) {
  return w.tools.execute(chat).find((one) => one.name === name);
}

const STARTED = [
  'Comando em background bg-t1: running',
  'Comando: pnpm dev',
  'Pasta: /work/loja',
  'Leia a saída com background_output (id: bg-t1) e pare com background_stop (id: bg-t1).',
].join('\n');

describe('BackgroundToolsService', () => {
  test('[BACK2-BUS-U01] a Claude Code chat in auto or full takes the three tools', () => {
    const w = world();
    expect([
      w.tools.execute(claude('auto')).map((one) => one.name),
      w.tools.execute(claude('dontAsk')).map((one) => one.name),
      w.tools.execute(claude('bypassPermissions')).map((one) => one.name),
    ]).toStrictEqual([NAMES, NAMES, NAMES]);
  });

  test('[BACK2-BUS-U02] a Codex chat in auto (workspace-write) or full takes the three tools', () => {
    const w = world();
    expect([
      w.tools.execute(codex('never', 'workspace-write')).map((one) => one.name),
      w.tools.execute(codex('never', 'danger-full-access')).map((one) => one.name),
    ]).toStrictEqual([NAMES, NAMES]);
  });

  test('[BACK2-BUS-U03] a chat that asks, accepts only edits or plans takes none, in either harness', () => {
    const w = world();
    expect([
      w.tools.execute(claude('default')),
      w.tools.execute(claude('acceptEdits')),
      w.tools.execute(claude('plan')),
      w.tools.execute(codex('on-request', 'workspace-write')),
      w.tools.execute(codex('never', 'read-only')),
    ]).toStrictEqual([[], [], [], [], []]);
  });

  test('[BACK2-BUS-U04] a chat that refuses the shell, or of a harness the assembly does not know, takes none', () => {
    const w = world();
    const unknown = { ...claude('auto'), runtime: { provider: 'outro', model: 'x' } };
    expect([w.tools.execute(claude('auto', ['Bash'])), w.tools.execute(unknown)]).toStrictEqual([
      [],
      [],
    ]);
  });

  test('[BACK2-BUS-U05] background_start starts the command in the folder of the chat and says so in the first line', async () => {
    const w = world();
    expect(await tool(w, claude('auto'), 'background_start')?.start({ command: 'pnpm dev' })).toBe(
      STARTED,
    );
    expect(w.supervisor.spawned.map((one) => one.cwd)).toStrictEqual(['/work/loja']);
  });

  test('[BACK2-BUS-U06] a command the queue of the project holds starts at once, without waiting nor taking a place in it', async () => {
    const w = world();
    const lanes = new LanesRepository();
    const busy = { id: 'a', command: 'pnpm dev', cwd: '/work/loja', since: AT };
    await lanes.enter('/work/loja', '1/a', busy, 1);
    expect(await tool(w, claude('auto'), 'background_start')?.start({ command: 'pnpm dev' })).toBe(
      STARTED,
    );
    expect(lanes.view('/work/loja')).toStrictEqual({ running: [busy], waiting: [] });
  });

  test('[BACK2-BUS-U07] what keeps a command from starting is the answer', async () => {
    const w = world();
    const start = tool(w, claude('auto'), 'background_start');
    expect([
      await start?.start({ command: 'pnpm dev', path: '/work/blog' }),
      await start?.start({}),
    ]).toStrictEqual([
      '/work/blog não é uma pasta do projeto /work/loja.',
      'Diga o comando a rodar em background.',
    ]);
  });

  test('[BACK2-BUS-U08] background_output reads the state and the new lines, and then says nothing is new', async () => {
    const w = world();
    const chat = claude('auto');
    await tool(w, chat, 'background_start')?.start({ command: 'pnpm dev' });
    w.supervisor.spawned[0]?.say('pronto\nouvindo');
    const output = tool(w, chat, 'background_output');
    expect(await output?.start({ id: 'bg-t1' })).toBe(
      [
        'Comando em background bg-t1: running',
        'Comando: pnpm dev',
        'Saída (2 linha(s) nova(s)):',
        'pronto',
        'ouvindo',
      ].join('\n'),
    );
    w.supervisor.spawned[0]?.say(' na 5173\n');
    expect(await output?.start({ id: 'bg-t1' })).toBe(
      [
        'Comando em background bg-t1: running',
        'Comando: pnpm dev',
        'Saída (1 linha(s) nova(s)):',
        'ouvindo na 5173',
      ].join('\n'),
    );
    expect(await output?.start({ id: 'bg-t1' })).toBe(
      [
        'Comando em background bg-t1: running',
        'Comando: pnpm dev',
        'Nenhuma linha nova desde a última leitura.',
      ].join('\n'),
    );
  });

  test('[BACK2-BUS-U09] background_output with all gives everything kept, and says how many lines left the limit', async () => {
    const w = world();
    const chat = claude('auto');
    await tool(w, chat, 'background_start')?.start({ command: 'pnpm dev' });
    const lines = Array.from({ length: 1002 }, (_, index) => `linha ${String(index)}`);
    w.supervisor.spawned[0]?.say(`${lines.join('\n')}\n`);
    const answer = await tool(w, chat, 'background_output')?.start({ id: 'bg-t1', all: true });
    expect(String(answer).split('\n').slice(0, 5)).toStrictEqual([
      'Comando em background bg-t1: running',
      'Comando: pnpm dev',
      '(2 linha(s) mais antiga(s) saíram do limite de 1000 antes desta leitura.)',
      'Saída (1000 linha(s)):',
      'linha 2',
    ]);
  });

  test('[BACK2-BUS-U10] background_output without id lists the commands of the chat, or says there are none', async () => {
    const w = world();
    const chat = claude('auto');
    const output = tool(w, chat, 'background_output');
    expect(await output?.start({})).toBe('Esta conversa não tem comandos em background.');
    await tool(w, chat, 'background_start')?.start({ command: 'pnpm dev' });
    w.supervisor.spawned[0]?.finish(1);
    await tool(w, chat, 'background_start')?.start({ command: 'pnpm watch' });
    await Promise.resolve();
    expect(await output?.start({})).toBe(
      [
        'Comandos em background desta conversa:',
        '- bg-t2: pnpm watch (running)',
        '- bg-t1: pnpm dev (exited (código 1))',
      ].join('\n'),
    );
  });

  test('[BACK2-BUS-U11] the id of a command of another chat is refused', async () => {
    const w = world();
    await tool(w, claude('auto'), 'background_start')?.start({ command: 'pnpm dev' });
    const other = { ...claude('auto'), id: 'c2' };
    expect([
      await tool(w, other, 'background_output')?.start({ id: 'bg-t1' }),
      await tool(w, other, 'background_stop')?.start({ id: 'bg-t1' }),
    ]).toStrictEqual([
      'bg-t1 não é um comando desta conversa.',
      'bg-t1 não é um comando desta conversa.',
    ]);
    expect(w.supervisor.spawned[0]?.stopped).toBe(false);
  });

  test('[BACK2-BUS-U12] background_stop stops the whole group and answers the final state', async () => {
    const w = world();
    const chat = claude('auto');
    await tool(w, chat, 'background_start')?.start({ command: 'pnpm dev' });
    expect(await tool(w, chat, 'background_stop')?.start({ id: 'bg-t1' })).toBe(
      ['Comando em background bg-t1: stopped (parado pelo agente)', 'Comando: pnpm dev'].join('\n'),
    );
    expect(w.supervisor.spawned[0]?.stopped).toBe(true);
  });
});
