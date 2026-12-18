import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../../shared/kernel/result';
import { FetchAdapter } from './fetch.adapter';

const BODY = 'pesos do modelo';
const SHA256 = createHash('sha256').update(BODY).digest('hex');

/** O que o servidor local serve, por caminho. */
const PAGES: Readonly<Record<string, string>> = {
  '/modelo': BODY,
  '/pacote.sha256': `${SHA256}  pacote.tar.gz\n`,
  '/grande': 'x'.repeat(2048),
  '/grande-modelo': 'x'.repeat(1024 * 1024),
};

const cleanups: (() => void)[] = [];

afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-download-'));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/**
 * Um servidor local que serve as páginas (com o tamanho de cada uma) e 404 no resto; devolve a URL
 * dele.
 */
async function serving(): Promise<string> {
  const server: Server = createServer((request, response) => {
    const page = PAGES[request.url ?? ''];
    response
      .writeHead((page === undefined && 404) || 200, {
        'content-length': Buffer.byteLength(page ?? ''),
      })
      .end(page ?? '');
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  cleanups.push(() => server.close());
  const address = server.address();
  const port = (typeof address === 'object' && address?.port) || 0;
  return `http://127.0.0.1:${String(port)}`;
}

/** A recusa de uma URL que não é https (nem http no 127.0.0.1). */
function refused(url: string) {
  return fail({
    code: 'download-failed',
    message: `Não deu para baixar ${url}: só https (ou http no 127.0.0.1).`,
  });
}

describe('FetchAdapter', () => {
  test('[FETCH-BUS-U01] saves the whole checked file at the target, telling how much arrived', async () => {
    const [url, dir] = [await serving(), folder()];
    const target = join(dir, 'modelo', 'encoder.onnx');
    const seen: number[] = [];
    const fetched = await new FetchAdapter().fetch(
      { url: `${url}/modelo`, target, sha256: SHA256 },
      (received) => seen.push(received),
    );
    expect([fetched, readFileSync(target, 'utf8'), seen.at(-1)]).toStrictEqual([
      ok(target),
      BODY,
      BODY.length,
    ]);
  });

  test('[FETCH-BUS-U02] a file that does not match its SHA-256 leaves nothing behind', async () => {
    const [url, dir] = [await serving(), folder()];
    const fetched = await new FetchAdapter().fetch(
      { url: `${url}/modelo`, target: join(dir, 'encoder.onnx'), sha256: '0'.repeat(64) },
      () => {},
    );
    expect([fetched.ok, !fetched.ok && fetched.error.code, readdirSync(dir)]).toStrictEqual([
      false,
      'download-corrupt',
      [],
    ]);
  });

  test('[FETCH-BUS-U03] an answer that is not the file is a failed download', async () => {
    const [url, dir] = [await serving(), folder()];
    expect(
      await new FetchAdapter().fetch(
        { url: `${url}/outro`, target: join(dir, 'encoder.onnx'), sha256: SHA256 },
        () => {},
      ),
    ).toStrictEqual(
      fail({ code: 'download-failed', message: `Não deu para baixar ${url}/outro: HTTP 404` }),
    );
  });

  test('[FETCH-BUS-U04] the progress says the size of the file when the server tells it', async () => {
    const [url, dir] = [await serving(), folder()];
    const seen: (readonly [number, number | null])[] = [];
    await new FetchAdapter().fetch(
      { url: `${url}/modelo`, target: join(dir, 'encoder.onnx'), sha256: SHA256 },
      (received, total) => seen.push([received, total]),
    );
    expect(seen.at(-1)).toStrictEqual([BODY.length, BODY.length]);
  });

  test('[FETCH-BUS-U05] reads a short text whole', async () => {
    const url = await serving();
    expect(await new FetchAdapter().read(`${url}/pacote.sha256`, 1024)).toStrictEqual(
      ok(`${SHA256}  pacote.tar.gz\n`),
    );
  });

  test('[FETCH-BUS-U06] a text over the limit is a failed download, and one that does not exist is not-found', async () => {
    const url = await serving();
    expect(await new FetchAdapter().read(`${url}/grande`, 1024)).toStrictEqual(
      fail({
        code: 'download-failed',
        message: `Não deu para baixar ${url}/grande: passou de 1024 bytes`,
      }),
    );
    expect(await new FetchAdapter().read(`${url}/outro`, 1024)).toStrictEqual(
      fail({ code: 'not-found', message: `${url}/outro não existe (HTTP 404).` }),
    );
  });

  test('[FETCH-BUS-U07] only https: plain http only on 127.0.0.1, and nothing that is not a URL', async () => {
    const dir = folder();
    expect(await new FetchAdapter().read('http://example.com/pacote.sha256', 1024)).toStrictEqual(
      refused('http://example.com/pacote.sha256'),
    );
    expect(await new FetchAdapter().read('file:///etc/passwd', 1024)).toStrictEqual(
      refused('file:///etc/passwd'),
    );
    expect(await new FetchAdapter().read('pacote.sha256', 1024)).toStrictEqual(
      refused('pacote.sha256'),
    );
    expect(
      await new FetchAdapter().fetch(
        { url: 'http://example.com/pacote', target: join(dir, 'pacote'), sha256: SHA256 },
        () => {},
      ),
    ).toStrictEqual(refused('http://example.com/pacote'));
    expect(readdirSync(dir)).toStrictEqual([]);
  });

  test('[FETCH-BUS-U08] a file that cannot be written is a failed download that leaves nothing behind', async () => {
    const [url, dir] = [await serving(), folder()];
    // O `.part` (`<nome>.<8 hex>.part`, 264 bytes) passa do limite de 255 bytes de um nome.
    const fetched = await new FetchAdapter().fetch(
      { url: `${url}/grande-modelo`, target: join(dir, 'modelo', 'a'.repeat(250)), sha256: SHA256 },
      () => {},
    );
    expect([
      fetched.ok,
      !fetched.ok && fetched.error.code,
      !fetched.ok && fetched.error.message.split(", open '")[0],
      readdirSync(join(dir, 'modelo')),
    ]).toStrictEqual([
      false,
      'download-failed',
      `Não deu para baixar ${url}/grande-modelo: ENAMETOOLONG: name too long`,
      [],
    ]);
  });
});
