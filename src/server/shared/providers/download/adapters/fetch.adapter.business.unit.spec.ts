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
const PAGES: Readonly<Record<string, string>> = { '/modelo': BODY };

const cleanups: (() => void)[] = [];

afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-download-'));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Um servidor local que serve o arquivo em `/modelo` (e 404 no resto); devolve a URL dele. */
async function serving(): Promise<string> {
  const server: Server = createServer((request, response) => {
    const page = PAGES[request.url ?? ''];
    response.writeHead((page === undefined && 404) || 200).end(page ?? '');
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  cleanups.push(() => server.close());
  const address = server.address();
  const port = (typeof address === 'object' && address?.port) || 0;
  return `http://127.0.0.1:${String(port)}`;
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
});
