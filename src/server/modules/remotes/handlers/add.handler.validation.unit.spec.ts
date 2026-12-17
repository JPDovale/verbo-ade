import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { LinkedRepository } from '../repositories/linked.repository';
import { AddService } from '../services/add.service';
import { AddHandler } from './add.handler';

const roots: string[] = [];

/** O handler numa pasta privada vazia, e a lista dela (o que ficou gravado). */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remotes-add-validation-'));
  roots.push(dir);
  const linked = new LinkedRepository(new FsAdapter(dir));
  return { linked, handler: new AddHandler(new AddService(linked, new RecordedMock())) };
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const HOST = 'host: Use o nome, o IP ou o apelido do ssh da máquina.';

describe('AddHandler (validation)', () => {
  test('[ADD-VAL-U01] refuses a host that would be read as an option of the ssh, and nothing is saved', async () => {
    const { linked, handler } = world();
    expect(
      await dispatch(handler, {
        name: 'Build',
        host: '-oProxyCommand=touch /tmp/x',
        user: null,
        port: null,
      }),
    ).toStrictEqual({ ok: false, error: { code: 'invalid-input', message: HOST } });
    expect(linked.all()).toStrictEqual({ ok: true, value: [] });
  });

  test('[ADD-VAL-U02] refuses a host with a space, with a user in it or empty', async () => {
    const { handler } = world();
    expect(
      await dispatch(handler, { name: 'Build', host: 'a b', user: null, port: null }),
    ).toStrictEqual({ ok: false, error: { code: 'invalid-input', message: HOST } });
    expect(
      await dispatch(handler, { name: 'Build', host: 'ana@srv', user: null, port: null }),
    ).toStrictEqual({ ok: false, error: { code: 'invalid-input', message: HOST } });
    expect(
      await dispatch(handler, { name: 'Build', host: '', user: null, port: null }),
    ).toStrictEqual({ ok: false, error: { code: 'invalid-input', message: HOST } });
  });

  test('[ADD-VAL-U03] refuses a user with a space or starting with a dash', async () => {
    const { handler } = world();
    const message = 'user: Use o usuário do ssh, sem espaços.';
    expect(
      await dispatch(handler, { name: 'Build', host: 'srv', user: 'ana souza', port: null }),
    ).toStrictEqual({ ok: false, error: { code: 'invalid-input', message } });
    expect(
      await dispatch(handler, { name: 'Build', host: 'srv', user: '-l', port: null }),
    ).toStrictEqual({ ok: false, error: { code: 'invalid-input', message } });
  });

  test('[ADD-VAL-U04] refuses a port out of range or that is not a whole number', async () => {
    const { handler } = world();
    expect(
      await dispatch(handler, { name: 'Build', host: 'srv', user: null, port: 0 }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'port: Too small: expected number to be >=1' },
    });
    expect(
      await dispatch(handler, { name: 'Build', host: 'srv', user: null, port: 65536 }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'port: Too big: expected number to be <=65535' },
    });
    expect(
      await dispatch(handler, { name: 'Build', host: 'srv', user: null, port: 22.5 }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'port: Invalid input: expected int, received number',
      },
    });
  });

  test('[ADD-VAL-U05] refuses a name that is only spaces or longer than 40, and trims the one it takes', async () => {
    const { handler } = world();
    expect(
      await dispatch(handler, { name: '   ', host: 'srv', user: null, port: null }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'name: Too small: expected string to have >=1 characters',
      },
    });
    expect(
      await dispatch(handler, { name: 'a'.repeat(41), host: 'srv', user: null, port: null }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'name: Too big: expected string to have <=40 characters',
      },
    });
    expect(
      await dispatch(handler, { name: '  Build  ', host: 'srv', user: null, port: null }),
    ).toStrictEqual({
      ok: true,
      value: { id: 'build', name: 'Build', host: 'srv', user: null, port: null },
    });
  });

  test('[ADD-VAL-U06] refuses a key the contract does not know, and a missing one', async () => {
    const { handler } = world();
    expect(
      await dispatch(handler, { name: 'Build', host: 'srv', user: null, port: null, id: 'local' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "id"' },
    });
    expect(await dispatch(handler, { name: 'Build', host: 'srv', user: null })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'port: Invalid input: expected number, received undefined',
      },
    });
  });
});
