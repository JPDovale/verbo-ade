import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { FileService } from './file.service';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-file-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function world(): FileService {
  const transcripts = new TranscriptsRepository(new FsAdapter(root()));
  transcripts.save({ id: 'c1', title: 'Oi', runtime: CODEX, createdAt: 'agora' });
  transcripts.saveImage('c1', 't1.JPG', 'AA==');
  transcripts.saveOutput('c1', 't2-c.log', 'a.txt\n');
  return new FileService(transcripts);
}

describe('FileService', () => {
  test('[CHFILS-BUS-U01] an attachment comes back as an image of its type', () => {
    expect(world().execute({ id: 'c1', path: 'attachments/t1.JPG' })).toStrictEqual({
      ok: true,
      value: { kind: 'image', mediaType: 'image/jpeg', data: 'AA==' },
    });
  });

  test('[CHFILS-BUS-U02] the output of a command comes back as text', () => {
    expect(world().execute({ id: 'c1', path: 'outputs/t2-c.log' })).toStrictEqual({
      ok: true,
      value: { kind: 'text', text: 'a.txt\n' },
    });
  });

  test('[CHFILS-BUS-U03] an attachment that is not an image is refused', () => {
    expect(world().execute({ id: 'c1', path: 'attachments/notes.txt' })).toStrictEqual({
      ok: false,
      error: { code: 'not-an-image', message: 'attachments/notes.txt não é uma imagem.' },
    });
  });

  test('[CHFILS-BUS-U04] a missing chat or file fails', () => {
    const files = world();
    expect(files.execute({ id: 'c9', path: 'outputs/t2-c.log' }).ok).toBe(false);
    expect(files.execute({ id: 'c1', path: 'outputs/nada.log' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'chats/c1/outputs/nada.log não existe.' },
    });
    expect(files.execute({ id: 'c1', path: 'attachments/nada.png' }).ok).toBe(false);
  });
});
