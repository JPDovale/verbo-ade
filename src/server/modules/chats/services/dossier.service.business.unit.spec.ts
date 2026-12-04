import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { z } from 'zod';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { SpecsRepository } from '../repositories/specs.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { DossierService } from './dossier.service';
import { ReadService } from './read.service';
import { SpecService } from './spec.service';
import { SpecifyService } from './specify.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-dossier-'));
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
/** Uma ferramenta da bancada que anota o que recebeu. */
function toolOf(name: string, seen: Record<string, unknown>[]): AppTool {
  return {
    name,
    description: `A ${name}.`,
    input: z.object({}),
    start: (input) => {
      seen.push(input);
      return Promise.resolve('feito');
    },
  };
}

/** O dossiê da execução, com a leitura, a write_spec e a spec no pull request. */
function dossierOf(w: ReturnType<typeof world>): DossierService {
  const spec = new SpecService(w.transcripts, w.specs);
  return new DossierService(
    new ReadService(w.transcripts),
    new SpecifyService(w.transcripts, w.specs, spec, new FixedMock(AT)),
    spec,
  );
}

/** As ferramentas do chat dado, sobre a bancada com o open_pull_request e o github. */
function benchOf(w: ReturnType<typeof world>, chat: Chat, seen: Record<string, unknown>[]) {
  const bench = [toolOf('open_pull_request', seen), toolOf('github', seen)];
  return { bench, tools: dossierOf(w).execute(chat, bench) };
}

const FIRST = { version: 1, at: AT, chat: 'deneb', agent: 'deneb' };
const SECOND = { ...FIRST, version: 2, at: '2026-12-03T11:00:00.000Z', note: 'sem o filtro' };

describe('DossierService', () => {
  test('[DOSSIE-BUS-U01] an agent keeps the bench and gets read_conversation and write_spec; a subagent only reads', () => {
    const w = world();
    const names = (chat: Chat) => benchOf(w, chat, []).tools.map((tool) => tool.name);
    expect(names(w.chats.deneb)).toStrictEqual([
      'open_pull_request',
      'github',
      'read_conversation',
      'write_spec',
    ]);
    expect(names(w.chats.ajuda)).toStrictEqual([
      'open_pull_request',
      'github',
      'read_conversation',
    ]);
  });

  test('[DOSSIE-BUS-U02] the pull request takes the spec at the end, folded, with the history of the versions', async () => {
    const w = world();
    w.specs.save('polaris', '# Spec 1', FIRST);
    w.specs.save('polaris', '# Spec 2', SECOND);
    const seen: Record<string, unknown>[] = [];
    const [open, github] = benchOf(w, w.chats.polaris, seen).tools;
    expect(open?.description).toBe(
      'A open_pull_request. Quando a execução tem spec (a da write_spec), ela vai junto, numa seção recolhível no fim do texto: não a cole no body.',
    );
    expect(github?.description).toBe('A github.');
    expect(await open?.start({ title: 'feat: x', body: 'Resumo.\n' })).toBe('feito');
    expect(seen).toStrictEqual([
      {
        title: 'feat: x',
        body: [
          'Resumo.',
          '',
          '<details>',
          '<summary>Spec da tarefa (versão 2 de 2)</summary>',
          '',
          `- Versão 1, ${AT} (deneb)`,
          '- Versão 2, 2026-12-03T11:00:00.000Z (deneb): sem o filtro',
          '',
          '---',
          '',
          '# Spec 2',
          '',
          '</details>',
          '',
        ].join('\n'),
      },
    ]);
  });

  test('[DOSSIE-BUS-U03] without a spec, or without a body, the pull request goes as the agent wrote it', async () => {
    const w = world();
    const seen: Record<string, unknown>[] = [];
    const { bench, tools } = benchOf(w, w.chats.deneb, seen);
    await tools[0]?.start({ title: 'feat: x', body: 'Resumo.' });
    w.specs.save('polaris', '# Spec 1', FIRST);
    await tools[0]?.start({ title: 'feat: x' });
    expect(seen).toStrictEqual([{ title: 'feat: x', body: 'Resumo.' }, { title: 'feat: x' }]);
    expect(tools[1]).toBe(bench[1]);
  });

  test('[DOSSIE-BUS-U04] a spec too long for GitHub is cut, keeping the body within its limit', async () => {
    const w = world();
    w.specs.save('polaris', 'a'.repeat(70_000), FIRST);
    const seen: Record<string, unknown>[] = [];
    await benchOf(w, w.chats.deneb, seen).tools[0]?.start({ title: 'feat: x', body: 'Resumo.' });
    const cut = '\n\n[…cortada: a spec inteira fica na execução, no Verbo ADE]\n\n</details>\n';
    expect(String(seen[0]?.['body']).length).toBe(
      65_536 - 1_000 + cut.length - '\n\n</details>\n'.length,
    );
    expect(String(seen[0]?.['body']).endsWith(`aaaa${cut}`)).toBe(true);
  });

  test('[DOSSIE-BUS-U05] without the spec services (an older assembly) only the reading is added', () => {
    const w = world();
    const bench = [toolOf('open_pull_request', [])];
    const tools = new DossierService(new ReadService(w.transcripts)).execute(w.chats.deneb, bench);
    expect(tools.map((tool) => tool.name)).toStrictEqual([
      'open_pull_request',
      'read_conversation',
    ]);
    expect(tools[0]).toBe(bench[0]);
  });
});
