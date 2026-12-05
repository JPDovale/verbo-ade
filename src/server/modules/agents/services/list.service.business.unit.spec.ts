import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import type { Entry } from '../../../shared/providers/documents/documents.provider';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { ListService } from './list.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-list-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const unreadable: AppError = { code: 'unreadable', message: 'Sem acesso à pasta.' };

/** Uma pasta que não se deixa listar. */
class UnlistableAdapter extends FsAdapter {
  override list(_folder: string): Result<readonly Entry[], AppError> {
    return fail(unreadable);
  }
}

/** A revisão que o disco dá ao arquivo: os 16 primeiros dígitos do sha256 do conteúdo. */
function revisionAt(dir: string, path: string): string {
  return createHash('sha256')
    .update(readFileSync(join(dir, path)))
    .digest('hex')
    .slice(0, 16);
}

describe('ListService', () => {
  test('[AGLISS-BUS-U01] answers the valid agents and the files that are not one', () => {
    const dir = root();
    mkdirSync(join(dir, 'agents'));
    mkdirSync(join(dir, 'agents/writer'), { recursive: true });
    writeFileSync(
      join(dir, 'agents/writer/agent.md'),
      '---\nname: Escritor\nruntime:\n  provider: codex\n  model: gpt-5\n  reasoningEffort: low\n  approvalPolicy: never\n  sandbox: read-only\n---\nEscreva.',
    );
    writeFileSync(join(dir, 'agents/notes.txt'), 'Anotações.');
    expect(
      new ListService(new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'))).execute(),
    ).toStrictEqual({
      ok: true,
      value: {
        agents: [
          {
            name: 'Escritor',
            description: '',
            runtime: {
              provider: 'codex',
              model: 'gpt-5',
              reasoningEffort: 'low',
              approvalPolicy: 'never',
              sandbox: 'read-only',
            },
            slug: 'writer',
            systemPrompt: 'Escreva.',
          },
        ],
        invalid: [
          {
            scope: 'config',
            path: 'agents/notes.txt',
            message: 'agents/notes.txt: a pasta agents só guarda uma pasta por agente.',
          },
        ],
        revisions: { writer: revisionAt(dir, 'agents/writer/agent.md') },
      },
    });
  });

  test('[AGLISS-BUS-U02] a folder that cannot be listed fails the same way', () => {
    expect(
      new ListService(
        new DefinitionsRepository(new UnlistableAdapter(root()), new FsAdapter('/')),
      ).execute(),
    ).toStrictEqual({ ok: false, error: unreadable });
  });
});
