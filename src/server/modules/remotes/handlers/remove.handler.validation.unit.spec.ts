import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { LinkedRepository } from '../repositories/linked.repository';
import { RemoveService } from '../services/remove.service';
import { RemoveHandler } from './remove.handler';

const roots: string[] = [];

const BUILD = { id: 'build', name: 'Build', host: '10.0.0.7', user: null, port: null };

/** O handler numa pasta privada com uma máquina ligada, e a lista dela. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remotes-remove-validation-'));
  roots.push(dir);
  const linked = new LinkedRepository(new FsAdapter(dir));
  linked.write([BUILD]);
  return { linked, handler: new RemoveHandler(new RemoveService(linked, new RecordedMock())) };
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('RemoveHandler (validation)', () => {
  test('[REMO1-VAL-U01] refuses an id that is not kebab-case, and nothing leaves the list', async () => {
    const { linked, handler } = world();
    expect(await dispatch(handler, { id: 'Build' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
    expect(await dispatch(handler, { id: '../build' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
    expect(linked.all()).toStrictEqual({ ok: true, value: [BUILD] });
  });

  test('[REMO1-VAL-U02] refuses a missing id and a key the contract does not know', async () => {
    const { handler } = world();
    expect(await dispatch(handler, {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Invalid input: expected string, received undefined',
      },
    });
    expect(await dispatch(handler, { id: 'build', host: '10.0.0.7' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "host"' },
    });
  });
});
