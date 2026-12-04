import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { SpecsRepository } from '../repositories/specs.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { SpecService } from './spec.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-spec-'));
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
const FIRST = { version: 1, at: AT, chat: 'deneb', agent: 'deneb' };
const SECOND = { ...FIRST, version: 2, at: '2026-12-03T11:00:00.000Z', note: 'sem o filtro' };

/** A execução com duas versões da spec. */
function specified() {
  const w = world();
  w.specs.save('polaris', '# Spec 1', FIRST);
  w.specs.save('polaris', '# Spec 2', SECOND);
  return { ...w, spec: new SpecService(w.transcripts, w.specs) };
}

describe('SpecService', () => {
  test('[SPEC1-BUS-U01] an execution without a spec has none', () => {
    const w = world();
    expect(new SpecService(w.transcripts, w.specs).execute({ id: 'deneb' })).toStrictEqual({
      ok: true,
      value: null,
    });
  });

  test('[SPEC1-BUS-U02] the orchestrator and the agents it called see the current version of the same spec', () => {
    const w = specified();
    const current = {
      ok: true,
      value: {
        root: 'polaris',
        path: w.path,
        version: 2,
        text: '# Spec 2',
        versions: [FIRST, SECOND],
      },
    };
    expect(w.spec.execute({ id: 'deneb' })).toStrictEqual(current);
    expect(w.spec.execute({ id: 'polaris' })).toStrictEqual(current);
    expect(w.spec.execute({ id: 'ajuda' })).toStrictEqual(current);
  });

  test('[SPEC1-BUS-U03] an earlier version is still there, to see what the triage asked to change', () => {
    const w = specified();
    expect(w.spec.execute({ id: 'ajuda', version: 1 })).toStrictEqual({
      ok: true,
      value: {
        root: 'polaris',
        path: w.path,
        version: 1,
        text: '# Spec 1',
        versions: [FIRST, SECOND],
      },
    });
  });

  test('[SPEC1-BUS-U04] a version that does not exist and a chat that does not exist are errors', () => {
    const w = specified();
    expect(w.spec.execute({ id: 'deneb', version: 5 })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'A spec desta execução não tem a versão 5.' },
    });
    expect(w.spec.execute({ id: 'nenhum' })).toStrictEqual(w.transcripts.read('nenhum'));
  });

  test('[SPEC1-BUS-U05] the spec of the person chat is not the one of the agent it delegated to', () => {
    expect(specified().spec.execute({ id: 'pedido' })).toStrictEqual({ ok: true, value: null });
  });
});
