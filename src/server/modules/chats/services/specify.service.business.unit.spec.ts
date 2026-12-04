import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { SpecsRepository } from '../repositories/specs.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { SpecService } from './spec.service';
import { SpecifyService } from './specify.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-specify-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const AT = '2026-12-03T10:00:00.000Z';

/** Um chat do projeto `loja`, com os campos dados. */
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
 * Uma execução: a pessoa delegou ao orquestrador (`polaris`), que chamou o especificador (`deneb`),
 * que chamou um subagente (`ajuda`).
 */
function world() {
  const dir = root();
  const transcripts = new TranscriptsRepository(new FsAdapter(dir));
  const specs = new SpecsRepository(new FsAdapter(dir));
  const chats = {
    pedido: chatOf('pedido'),
    polaris: chatOf('polaris', { subject: { kind: 'agent', slug: 'polaris' }, parent: 'pedido' }),
    deneb: chatOf('deneb', { subject: { kind: 'agent', slug: 'deneb' }, parent: 'polaris' }),
    ajuda: chatOf('ajuda', { subagent: { caller: 'deneb', label: 'mapa' } }),
  };
  Object.values(chats).forEach((chat) => transcripts.save(chat));
  return { dir, transcripts, specs, chats, path: join(dir, 'chats/polaris/spec.md') };
}
/** A `write_spec` do chat dado, com o relógio parado em `AT`. */
function toolOf(w: ReturnType<typeof world>, chat: Chat, specs = w.specs) {
  const spec = new SpecService(w.transcripts, specs);
  return new SpecifyService(w.transcripts, specs, spec, new FixedMock(AT)).execute(chat);
}

const DESCRIPTION =
  'Grava a spec da tarefa desta execução no Verbo ADE (fora do repositório: nunca entra no diff) e devolve o caminho estável dela, que não muda entre as versões e sobrevive a um reboot. Os outros agentes da execução leem esse arquivo: passe a eles só o caminho, nunca a spec colada. Para ajustar, grave a spec inteira de novo, com o que mudou em note: as versões anteriores ficam guardadas, e o pull request aberto pelo open_pull_request leva a atual.';

describe('SpecifyService', () => {
  test('[SPECIF-BUS-U01] only an agent of a project gets write_spec: not the person, a subagent or a chat outside a project', () => {
    const w = world();
    const { runtime } = w.chats.deneb;
    const loose: Chat = {
      id: 'solto',
      title: '',
      runtime,
      createdAt: AT,
      subject: { kind: 'agent', slug: 'deneb' },
    };
    expect(toolOf(w, w.chats.pedido)).toBe(null);
    expect(toolOf(w, w.chats.ajuda)).toBe(null);
    expect(toolOf(w, loose)).toBe(null);
    expect(toolOf(w, w.chats.deneb)?.name).toBe('write_spec');
  });

  test('[SPECIF-BUS-U02] writes the first version at the stable path of the execution and says so', async () => {
    const w = world();
    const tool = toolOf(w, w.chats.deneb);
    expect(tool?.description).toBe(`${DESCRIPTION}\n\nEsta execução ainda não tem spec.`);
    expect(await tool?.start({ content: '# Spec' })).toBe(
      `Spec gravada (versão 1) em ${w.path}\nEsse caminho não muda entre as versões: passe-o aos outros agentes da execução.`,
    );
    expect(w.specs.versions('polaris')).toStrictEqual({
      ok: true,
      value: [{ version: 1, at: AT, chat: 'deneb', agent: 'deneb' }],
    });
  });

  test('[SPECIF-BUS-U03] the same text again is not a new version', async () => {
    const w = world();
    await toolOf(w, w.chats.deneb)?.start({ content: '# Spec' });
    expect(await toolOf(w, w.chats.deneb)?.start({ content: '# Spec' })).toBe(
      `A spec não mudou: segue em ${w.path} (versão 1).`,
    );
    expect(w.specs.versions('polaris')).toStrictEqual({
      ok: true,
      value: [{ version: 1, at: AT, chat: 'deneb', agent: 'deneb' }],
    });
  });

  test('[SPECIF-BUS-U04] an adjusted spec is a new version with what changed, and every agent of the execution is told where it is', async () => {
    const w = world();
    await toolOf(w, w.chats.deneb)?.start({ content: '# Spec' });
    expect(
      await toolOf(w, w.chats.polaris)?.start({ content: '# Spec 2', note: 'sem o filtro' }),
    ).toBe(
      `Spec gravada (versão 2) em ${w.path}\nEsse caminho não muda entre as versões: passe-o aos outros agentes da execução.`,
    );
    expect(w.specs.text('polaris', 1)).toStrictEqual({ ok: true, value: '# Spec' });
    expect(w.specs.versions('polaris')).toStrictEqual({
      ok: true,
      value: [
        { version: 1, at: AT, chat: 'deneb', agent: 'deneb' },
        { version: 2, at: AT, chat: 'polaris', agent: 'polaris', note: 'sem o filtro' },
      ],
    });
    expect(toolOf(w, w.chats.deneb)?.description).toBe(
      `${DESCRIPTION}\n\nA spec desta execução está em ${w.path} (versão 2, de ${AT}): leia o arquivo.`,
    );
  });

  test('[SPECIF-BUS-U05] without the text, or when the disk fails, nothing is written and the model is told', async () => {
    const w = world();
    expect(await toolOf(w, w.chats.deneb)?.start({ note: 'só a nota' })).toBe(
      'Diga a spec inteira, em Markdown (content).',
    );
    const broken = { code: 'io-failed', message: 'disco cheio' };
    const faulty = new SpecsRepository(
      new FaultyMock(new FsAdapter(w.dir), { 'chats/polaris/spec/1.md': broken }),
    );
    expect(await toolOf(w, w.chats.deneb, faulty)?.start({ content: '# Spec' })).toBe(
      'A spec não foi gravada: disco cheio',
    );
    expect(w.specs.versions('polaris')).toStrictEqual({ ok: true, value: [] });
  });
});
