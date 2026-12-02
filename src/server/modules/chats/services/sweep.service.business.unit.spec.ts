import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, assert, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { ChatPull } from '../../../../shared/schemas/metrics.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { SweepService } from './sweep.service';

const AT = '2026-12-02T03:19:53.638Z';
const PR = 'https://github.com/ana/loja/pull/366';
const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function chatOf(id: string, project?: string): Chat {
  return {
    id,
    title: 'Oi',
    createdAt: AT,
    project,
    runtime: {
      provider: 'codex',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'high',
      approvalPolicy: 'never',
      sandbox: 'workspace-write',
    },
  };
}

/**
 * Um chat de projeto que abriu o PR pelo shell (a saída inteira no disco, o resumo sem o endereço),
 * um que só leu um PR e um fora de projeto que também abriu um.
 */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-sweep-'));
  roots.push(dir);
  const transcripts = new TranscriptsRepository(new FsAdapter(dir));
  transcripts.save(chatOf('opened', '/projetos/loja'));
  transcripts.save(chatOf('read', '/projetos/loja'));
  transcripts.save(chatOf('loose'));
  const create = {
    type: 'tool',
    call: 't1',
    name: 'Bash',
    input: 'gh pr create --fill',
    at: AT,
  } as const;
  const output = transcripts.saveOutput(
    'opened',
    'x-t1.log',
    `Warning: 2 uncommitted changes\n${PR}\n`,
  );
  assert(output.ok);
  const saved = output.value;
  transcripts.append('opened', create);
  transcripts.append('opened', {
    type: 'result',
    call: 't1',
    ok: true,
    summary: 'Warning: 2 uncommitted changes',
    output: saved,
    at: AT,
  });
  transcripts.append('read', {
    type: 'tool',
    call: 't2',
    name: 'Bash',
    input: 'gh pr view 366',
    at: AT,
  });
  transcripts.append('read', { type: 'result', call: 't2', ok: true, summary: PR, at: AT });
  transcripts.append('loose', create);
  transcripts.append('loose', { type: 'result', call: 't1', ok: true, summary: PR, at: AT });
  const linked: ChatPull[] = [];
  const links = {
    execute: (link: ChatPull) => {
      linked.push(link);
      return ok(link);
    },
  };
  return { linked, sweep: new SweepService(transcripts, links) };
}

describe('SweepService', () => {
  test('[CHSWEP-BUS-U01] links the PRs that project chats opened by a command, reading the whole output from disk', () => {
    const { linked, sweep } = world();
    expect(sweep.execute()).toStrictEqual({ ok: true, value: 1 });
    expect(linked).toStrictEqual([
      { chat: 'opened', project: '/projetos/loja', url: PR, openedByAgent: true },
    ]);
  });

  test('[CHSWEP-BUS-U02] a link that fails does not stop the sweep, and comes back at the end', () => {
    const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-sweep-'));
    roots.push(dir);
    const transcripts = new TranscriptsRepository(new FsAdapter(dir));
    const error = { code: 'invalid-chat-pull', message: 'Vínculo de PR inválido.' };
    const tried: string[] = [];
    const links = {
      execute: (link: ChatPull) => {
        tried.push(link.chat);
        return { ok: false as const, error };
      },
    };
    const create = {
      type: 'tool',
      call: 't1',
      name: 'Bash',
      input: 'gh pr create',
      at: AT,
    } as const;
    const done = { type: 'result', call: 't1', ok: true, summary: PR, at: AT } as const;
    transcripts.save(chatOf('one', '/projetos/loja'));
    transcripts.save(chatOf('two', '/projetos/loja'));
    transcripts.append('one', create);
    transcripts.append('one', done);
    transcripts.append('two', create);
    transcripts.append('two', done);
    expect(new SweepService(transcripts, links).execute()).toStrictEqual({ ok: false, error });
    expect(tried.toSorted()).toStrictEqual(['one', 'two']);
  });

  test('[CHSWEP-BUS-U03] a command cut short in the history, whose whole output ends on the address alone, also opened a PR', () => {
    const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-sweep-'));
    roots.push(dir);
    const transcripts = new TranscriptsRepository(new FsAdapter(dir));
    transcripts.save(chatOf('cut', '/projetos/loja'));
    const output = transcripts.saveOutput('cut', 'x-t1.log', `${PR}\n`);
    assert(output.ok);
    const input = "cd /copia && cat > pr.md <<'EOF'\n## O que muda…";
    transcripts.append('cut', { type: 'tool', call: 't1', name: 'Bash', input, at: AT });
    transcripts.append('cut', {
      type: 'result',
      call: 't1',
      ok: true,
      summary: PR,
      output: output.value,
      at: AT,
    });
    const linked: ChatPull[] = [];
    const links = {
      execute: (link: ChatPull) => {
        linked.push(link);
        return ok(link);
      },
    };
    expect(new SweepService(transcripts, links).execute()).toStrictEqual({ ok: true, value: 1 });
    expect(linked).toStrictEqual([
      { chat: 'cut', project: '/projetos/loja', url: PR, openedByAgent: true },
    ]);
  });
});
