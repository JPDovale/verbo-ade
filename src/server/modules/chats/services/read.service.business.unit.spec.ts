import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { ReadService } from './read.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-read-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const AT = '2026-11-28T09:00:00.000Z';

/** Um chat do projeto dado (sem projeto, fora de um), com os campos dados. */
function chatOf(id: string, fields: Partial<Chat> = {}): Chat {
  return {
    id,
    title: '',
    runtime: {
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'medium',
      permissionMode: 'auto',
      allowedTools: [],
      disallowedTools: [],
    },
    createdAt: AT,
    project: '/repos/loja',
    ...fields,
  };
}

/**
 * Um avaliador e duas conversas do projeto `loja`: a da pessoa e a do implementador (chamado por ela,
 * na cópia da tarefa, com um turno inteiro), além de uma de outro projeto.
 */
function world() {
  const transcripts = new TranscriptsRepository(new FsAdapter(folder()));
  transcripts.save(chatOf('avaliador', { subject: { kind: 'agent', slug: 'arcturus' } }));
  transcripts.save(chatOf('pedido', { title: 'Excluir veículo' }));
  transcripts.save(
    chatOf('tarefa', {
      subject: { kind: 'agent', slug: 'rigel' },
      parent: 'pedido',
      worktree: { path: '/copias/busca', branch: 'verbo/busca', from: 'develop' },
    }),
  );
  transcripts.save(chatOf('alheia', { project: '/repos/outro' }));
  transcripts.append('tarefa', { type: 'user', at: AT, text: 'Implemente a spec.', images: [] });
  transcripts.append('tarefa', { type: 'reasoning', at: AT, text: 'pensando' });
  transcripts.append('tarefa', {
    type: 'tool',
    at: AT,
    call: 'c1',
    name: 'Bash',
    input: 'pnpm test',
  });
  transcripts.append('tarefa', {
    type: 'result',
    at: AT,
    call: 'c1',
    ok: false,
    summary: '2 falharam',
  });
  transcripts.append('tarefa', {
    type: 'evals',
    at: AT,
    round: 1,
    of: 3,
    results: [
      { name: 'Prettier', passed: true, code: 0, output: '', error: null },
      { name: 'Tipos', passed: false, code: 2, output: 'erro', error: null },
    ],
  });
  transcripts.append('tarefa', { type: 'text', at: AT, text: 'Pronto.' });
  transcripts.append('tarefa', { type: 'end', at: AT, ok: true });
  return { transcripts, read: new ReadService(transcripts) };
}

/** O que a ferramenta diz de uma conversa que não pode ler. */
function refused(id: string): string {
  return `A conversa ${id} não é de outra conversa deste projeto: veja a lista na descrição.`;
}

describe('ReadService', () => {
  test('[READ-BUS-U01] a chat in a project lists the other conversations of it; outside a project, no tool', () => {
    const { read } = world();
    const tool = read.execute(
      chatOf('avaliador', { subject: { kind: 'agent', slug: 'arcturus' } }),
    );
    expect(tool?.name).toBe('read_conversation');
    expect(tool?.description.split('\n\n')[1]?.split('\n').toSorted()).toStrictEqual([
      `- \`pedido\`: chat da pessoa — "Excluir veículo" · ${AT}`,
      `- \`tarefa\`: agente rigel — sem título · branch verbo/busca · chamada por pedido · ${AT}`,
      'Conversas do projeto, das mais novas para as mais antigas:',
    ]);
    expect(read.execute(chatOf('solto', { project: undefined }))).toBe(null);
    expect(read.execute(chatOf('sozinho', { project: '/repos/vazio' }))).toBe(null);
  });

  test('[READ-BUS-U02] reads the messages, the tools with their results, the evals and the end of each turn', async () => {
    const { read } = world();
    const tool = read.execute(chatOf('avaliador'));
    expect(await tool?.start({ conversation: 'tarefa' })).toBe(
      [
        `\`tarefa\`: agente rigel — sem título · branch verbo/busca · chamada por pedido · ${AT}`,
        '',
        `[${AT}] mensagem recebida:\nImplemente a spec.`,
        `[${AT}] → Bash: pnpm test`,
        `[${AT}] ← falhou: 2 falharam`,
        `[${AT}] evals, rodada 1 de 3: Prettier passou, Tipos falhou`,
        `[${AT}] resposta:\nPronto.`,
        `[${AT}] fim do turno: bem`,
      ].join('\n'),
    );
    expect(await tool?.start({ conversation: 'tarefa', start: 6 })).toBe(
      `\`tarefa\`: agente rigel — sem título · branch verbo/busca · chamada por pedido · ${AT}\n\n[${AT}] fim do turno: bem`,
    );
  });

  test('[READ-BUS-U03] a conversation of another project, its own or one that does not exist is refused', async () => {
    const { read } = world();
    const tool = read.execute(chatOf('avaliador'));
    expect(await tool?.start({ conversation: 'alheia' })).toBe(refused('alheia'));
    expect(await tool?.start({ conversation: 'avaliador' })).toBe(refused('avaliador'));
    expect(await tool?.start({ conversation: 'nenhuma' })).toBe(refused('nenhuma'));
    expect(await tool?.start({})).toBe('Diga a conversa (conversation).');
  });

  test('[READ-BUS-U04] a long conversation comes in pages, saying where to go on', async () => {
    const { transcripts, read } = world();
    const long = 'x'.repeat(30_000);
    transcripts.append('pedido', { type: 'user', at: AT, text: long, images: [] });
    transcripts.append('pedido', { type: 'text', at: AT, text: long });
    const tool = read.execute(chatOf('avaliador'));
    expect(await tool?.start({ conversation: 'pedido' })).toBe(
      `\`pedido\`: chat da pessoa — "Excluir veículo" · ${AT}\n\n[${AT}] mensagem recebida:\n${long}\n\n(continua: start 1 de 2 eventos)`,
    );
    expect(await tool?.start({ conversation: 'pedido', start: 1 })).toBe(
      `\`pedido\`: chat da pessoa — "Excluir veículo" · ${AT}\n\n[${AT}] resposta:\n${long}`,
    );
    expect(await tool?.start({ conversation: 'pedido', start: 5 })).toBe(
      `\`pedido\`: chat da pessoa — "Excluir veículo" · ${AT}\n\n(sem eventos a partir daqui)`,
    );
  });
});
