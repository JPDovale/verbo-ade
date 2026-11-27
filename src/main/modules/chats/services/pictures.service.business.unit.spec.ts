import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { PicturesService } from './pictures.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'imago-pictures-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma pasta de configuração e um "disco" (a raiz de onde os caminhos absolutos são lidos). */
function world(): { config: string; disk: string; pictures: PicturesService } {
  const config = root();
  const disk = root();
  mkdirSync(join(disk, 'tmp'));
  writeFileSync(join(disk, 'tmp/foto.PNG'), 'png!');
  writeFileSync(join(disk, 'tmp/b.jpeg'), 'jpg!');
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  return {
    config,
    disk,
    pictures: new PicturesService(transcripts, new FsAdapter(disk), new FixedMock()),
  };
}

describe('PicturesService', () => {
  test('[CHPICS-BUS-U01] copies each image of the disk shown in Markdown to attachments/ and points the link to the copy', () => {
    const { config, pictures } = world();
    expect(
      pictures.execute('c1', 'Veja: ![Uma foto](/tmp/foto.PNG) e ![](file:///tmp/b.jpeg).'),
    ).toStrictEqual({
      ok: true,
      value: 'Veja: ![Uma foto](attachments/t1.png) e ![](attachments/t2.jpg).',
    });
    expect(readFileSync(join(config, 'chats/c1/attachments/t1.png'), 'utf8')).toBe('png!');
    expect(readFileSync(join(config, 'chats/c1/attachments/t2.jpg'), 'utf8')).toBe('jpg!');
  });

  test('[CHPICS-BUS-U02] a missing file, a web image or a file that is not an image stays as it was', () => {
    const { pictures } = world();
    const text =
      '![sumiu](/tmp/nada.png) ![web](https://x.dev/a.png) ![doc](/tmp/a.pdf) [link](/tmp/foto.PNG)';
    expect(pictures.execute('c1', text)).toStrictEqual({ ok: true, value: text });
  });
});
