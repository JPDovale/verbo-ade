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

/**
 * Baixa pelo `fetch` do Node, gravando aos poucos num temporário novo ao lado do destino (`wx`) e
 * medindo o SHA-256 no caminho. Só um arquivo inteiro e conferido é renomeado para o destino; um
 * download que para no meio, que demora sem chegar nada ou que não confere não deixa nada para trás.
 */
export class FetchAdapter extends DownloadProvider {
  override async fetch(
    remote: Remote,
    progress: (received: number) => void,
  ): Promise<Result<string, AppError>> {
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
        progress(received);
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
}
