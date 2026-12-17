import { createHash, randomBytes } from 'node:crypto';
import { createWriteStream, mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { finished } from 'node:stream/promises';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { DownloadProvider, type Remote } from '../download.provider';

/** Quanto o servidor espera sem chegar nenhum byte antes de desistir. */
const STALLED_MS = 60_000;

function failure(url: string, error: unknown): AppError {
  const message = error instanceof Error ? error.message : String(error);
  return { code: 'download-failed', message: `Não deu para baixar ${url}: ${message}` };
}

/** Só `https:`; `http:` só no `127.0.0.1`, para reproduzir com um servidor local. */
function allowed(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' || (protocol === 'http:' && hostname === '127.0.0.1');
  } catch {
    return false;
  }
}

function refused(url: string): Result<never, AppError> {
  return fail({
    code: 'download-failed',
    message: `Não deu para baixar ${url}: só https (ou http no 127.0.0.1).`,
  });
}

/** O tamanho que o servidor diz que a resposta tem; `null` quando ele não diz. */
function lengthOf(response: Response): number | null {
  const length = Number(response.headers.get('content-length') ?? Number.NaN);
  return Number.isSafeInteger(length) && length > 0 ? length : null;
}

/**
 * Baixa pelo `fetch` do Node, gravando aos poucos num temporário novo ao lado do destino (`wx`) e
 * medindo o SHA-256 no caminho. Só um arquivo inteiro e conferido é renomeado para o destino; um
 * download que para no meio, que demora sem chegar nada ou que não confere não deixa nada para trás.
 */
export class FetchAdapter extends DownloadProvider {
  override async fetch(
    remote: Remote,
    progress: (received: number, total: number | null) => void,
  ): Promise<Result<string, AppError>> {
    if (!allowed(remote.url)) return refused(remote.url);
    const temporary = `${remote.target}.${randomBytes(4).toString('hex')}.part`;
    const abort = new AbortController();
    let stalled = setTimeout(() => abort.abort(), STALLED_MS);
    try {
      const response = await fetch(remote.url, { signal: abort.signal, redirect: 'follow' });
      if (!response.ok || response.body === null)
        return fail(failure(remote.url, new Error(`HTTP ${String(response.status)}`)));
      mkdirSync(dirname(remote.target), { recursive: true });
      const file = createWriteStream(temporary, { flags: 'wx' });
      const hash = createHash('sha256');
      const total = lengthOf(response);
      let received = 0;
      for await (const chunk of response.body) {
        clearTimeout(stalled);
        stalled = setTimeout(() => abort.abort(), STALLED_MS);
        hash.update(chunk);
        received += chunk.length;
        if (!file.write(chunk))
          await new Promise<void>((resume) => {
            file.once('drain', () => resume());
          });
        progress(received, total);
      }
      file.end();
      await finished(file);
      const sha256 = hash.digest('hex');
      if (sha256 !== remote.sha256) {
        rmSync(temporary, { force: true });
        return fail({
          code: 'download-corrupt',
          message: `O arquivo baixado de ${remote.url} não confere (SHA-256 ${sha256}).`,
        });
      }
      renameSync(temporary, remote.target);
      return ok(remote.target);
    } catch (error) {
      rmSync(temporary, { force: true });
      return fail(failure(remote.url, error));
    } finally {
      clearTimeout(stalled);
    }
  }

  override async read(url: string, maxBytes: number): Promise<Result<string, AppError>> {
    if (!allowed(url)) return refused(url);
    const abort = new AbortController();
    const stalled = setTimeout(() => abort.abort(), STALLED_MS);
    try {
      const response = await fetch(url, { signal: abort.signal, redirect: 'follow' });
      if (response.status === 404)
        return fail({ code: 'not-found', message: `${url} não existe (HTTP 404).` });
      if (!response.ok || response.body === null)
        return fail(failure(url, new Error(`HTTP ${String(response.status)}`)));
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        // Sair do laço fecha a resposta: o resto não é lido.
        if (size > maxBytes)
          return fail(failure(url, new Error(`passou de ${String(maxBytes)} bytes`)));
        chunks.push(chunk);
      }
      return ok(Buffer.concat(chunks).toString('utf8'));
    } catch (error) {
      return fail(failure(url, error));
    } finally {
      clearTimeout(stalled);
    }
  }
}
