import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { ContinueService } from './continue.service';
import type { Launch } from './delegate.service';
import { ReachService } from './reach.service';

const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-continue-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um chat com o agente dado, nascido no dia dado, delegado por `parent` (sem ele, da pessoa). */
function chat(id: string, slug: string, day: string, parent?: string): Chat {
  return {
    id,
    title: '',
    runtime: CLAUDE,
    createdAt: `2026-11-${day}T09:00:00.000Z`,
    subject: { kind: 'agent', slug },
    parent,
  };
}

/** O chat livre da pessoa, sem projeto. */
const FREE: Chat = {
  id: 'livre',
  title: '',
  runtime: CLAUDE,
  createdAt: '2026-11-20T09:00:00.000Z',
};

const AT = '2026-11-28T09:00:00.000Z';
const WORKTREE = { path: '/sandboxes/busca-t1', branch: 'verbo/busca', from: 'main' };

/**
 * Os agentes `dev` e `revisor`; a sala `time`, liderada pelo dev, com o revisor. As conversas, da
 * mais velha à mais nova: `sem-nada` (o dev, sem mensagens), `quebrou` (o revisor, com erro),
 * `pronta` (o dev, terminou), `caiu` (o dev, parou no meio de um turno, numa cópia de trabalho),
 * `rodando` (o revisor, trabalhando agora) e, num projeto, `longe` (o dev).
 */
function world(
  reply: Result<{ ok: boolean; text: string }, AppError> = {
    ok: true,
    value: { ok: true, text: 'Feito.' },
  },
) {
  const config = root();
  const definitions = new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/'));
  definitions.write({
    slug: 'dev',
    name: 'Dev',
    description: '',
    runtime: CLAUDE,
    systemPrompt: '',
  });
  definitions.write({
    slug: 'revisor',
    name: 'Revisor',
    description: '',
    runtime: CLAUDE,
    systemPrompt: '',
  });
  const plans = new PlansRepository(new FsAdapter(config), new FsAdapter('/'));
  plans.write({
    slug: 'time',
    name: 'Time',
    description: '',
    lead: 'dev',
    members: ['dev', 'revisor'],
    links: [],
    brief: '',
  });
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  transcripts.save(FREE);
  transcripts.save(chat('sem-nada', 'dev', '21'));
  transcripts.save(chat('quebrou', 'revisor', '22', 'livre'));
  transcripts.append('quebrou', { type: 'user', at: AT, text: 'Revise', images: [] });
  transcripts.append('quebrou', { type: 'end', at: AT, ok: false });
  transcripts.save({ ...chat('pronta', 'dev', '23', 'livre'), title: 'Busca por CEP' });
  transcripts.append('pronta', { type: 'user', at: AT, text: 'Faça', images: [] });
  transcripts.append('pronta', { type: 'end', at: AT, ok: true });
  transcripts.save({ ...chat('caiu', 'dev', '24', 'livre'), worktree: WORKTREE });
  transcripts.append('caiu', { type: 'user', at: AT, text: 'Faça', images: [] });
  transcripts.append('caiu', { type: 'text', at: AT, text: 'Começando…' });
  transcripts.save(chat('rodando', 'revisor', '25', 'livre'));
  transcripts.save({ ...chat('longe', 'dev', '26'), project: '/repos/loja' });
  const turns = new TurnsRepository();
  turns.start('rodando');
  const launched: (readonly [string, string])[] = [];
  const launch: Launch = (id, text) => {
    launched.push([id, text]);
    return { ok: true, value: Promise.resolve(reply) };
  };
  const resume = new ContinueService(
    new ReachService(definitions, plans, transcripts),
    transcripts,
    turns,
  );
  return { resume, launch, launched };
}

/** Um turno que nem começa: o chat está ocupado. */
const refusing: Launch = () => ({ ok: false, error: { code: 'busy', message: 'Ocupado.' } });

/** A ferramenta, quando há. */
function toolOf(result: Result<AppTool | null, AppError>): AppTool | undefined {
  return (result.ok && result.value) || undefined;
}

describe('ContinueService', () => {
  test('[CONTIN-BUS-U01] the person sees the conversations of agents of the place, newest first, with where each one stopped', () => {
    const { resume, launch } = world();
    const tool = toolOf(resume.execute(FREE, launch));
    expect(tool?.name).toBe('continue_agent');
    expect(tool?.description.split('\n\n').slice(1)).toStrictEqual([
      'Você não espera por ele: ele segue no chat dele, na barra lateral, onde a pessoa acompanha.',
      [
        'Conversas que você pode retomar (conversation), das mais novas para as mais antigas:',
        '- `rodando`: Revisor — sem título · trabalhando agora',
        '- `caiu`: Dev — sem título · parou no meio de um turno · branch verbo/busca',
        '- `pronta`: Dev — "Busca por CEP" · terminou o último turno',
        '- `quebrou`: Revisor — sem título · parou com erro',
        '- `sem-nada`: Dev — sem título · ainda sem mensagens',
      ].join('\n'),
    ]);
    expect(Object.keys(tool?.input.shape ?? {})).toStrictEqual(['conversation', 'message']);
  });

  test('[CONTIN-BUS-U02] the person resumes a stopped conversation, and the agent goes on in it without anyone waiting', async () => {
    const { resume, launch, launched } = world();
    const tool = toolOf(resume.execute(FREE, launch));
    expect(await tool?.start({ conversation: 'caiu', message: 'Continue de onde parou.' })).toBe(
      'Dev retomou a conversa caiu e segue nela, no chat dele, na barra lateral. Não espere por ele: termine o seu turno contando à pessoa o que retomou.',
    );
    expect(launched).toStrictEqual([['caiu', 'Continue de onde parou.']]);
  });

  test('[CONTIN-BUS-U03] an agent with a delegated task resumes the agents it reaches and waits for the reply', async () => {
    const { resume, launch, launched } = world();
    const lead = chat('lider', 'dev', '27', 'livre');
    const tool = toolOf(resume.execute(lead, launch));
    expect(tool?.description.split('\n\n').slice(1)).toStrictEqual([
      'Você espera ele terminar: a resposta dele volta aqui.',
      [
        'Conversas que você pode retomar (conversation), das mais novas para as mais antigas:',
        '- `rodando`: Revisor — sem título · trabalhando agora',
        '- `quebrou`: Revisor — sem título · parou com erro',
      ].join('\n'),
    ]);
    expect(await tool?.start({ conversation: 'quebrou', message: 'Tente de novo.' })).toBe(
      'Revisor retomou e respondeu (conversation: quebrou):\n\nFeito.',
    );
    expect(launched).toStrictEqual([['quebrou', 'Tente de novo.']]);
  });

  test('[CONTIN-BUS-U04] one that is running, out of reach or unknown is not resumed, and says why', async () => {
    const { resume, launch, launched } = world();
    const tool = toolOf(resume.execute(chat('lider', 'dev', '27', 'livre'), launch));
    expect(await tool?.start({ conversation: 'rodando', message: 'Siga' })).toBe(
      'Revisor ainda está trabalhando na conversa rodando: espere ela terminar.',
    );
    expect(await tool?.start({ conversation: 'pronta', message: 'Siga' })).toBe(
      'A conversa pronta não é de um agente que você pode retomar daqui: veja a lista na descrição.',
    );
    expect(await tool?.start({ conversation: 'sumida', message: 'Siga' })).toBe(
      'A conversa sumida não é de um agente que você pode retomar daqui: veja a lista na descrição.',
    );
    expect(await tool?.start({ conversation: 'quebrou' })).toBe(
      'Diga a conversa (conversation) e o que o agente deve fazer (message).',
    );
    expect(launched).toStrictEqual([]);
  });

  test('[CONTIN-BUS-U05] a turn that does not start says why; a room, or a place with nothing to resume, has no tool', async () => {
    const { resume } = world();
    const tool = toolOf(resume.execute(FREE, refusing));
    expect(await tool?.start({ conversation: 'pronta', message: 'Siga' })).toBe(
      'Dev não retomou a conversa: Ocupado.',
    );
    const room: Chat = { ...FREE, id: 'sala', subject: { kind: 'room', slug: 'time' } };
    const empty: Chat = { ...FREE, id: 'vazio', project: '/repos/outro' };
    expect(resume.execute(room, refusing)).toStrictEqual({ ok: true, value: null });
    expect(resume.execute(empty, refusing)).toStrictEqual({ ok: true, value: null });
  });
});
