import { z } from 'zod';
import { describe, expect, test } from 'vitest';
import { defineContract } from '../../../shared/kernel/contract';
import { fail, ok } from '../../../shared/kernel/result';
import { dispatch } from './dispatch';
import type { Handler } from './handler';

const contract = defineContract('notes', {
  read: {
    input: z.strictObject({ id: z.string() }),
    output: z.strictObject({ title: z.string() }),
  },
});

function handlerAnswering(answer: unknown, seen: unknown[] = []): Handler {
  return {
    contract: contract.read,
    handle: (input) => {
      seen.push(input);
      return Promise.resolve(ok(answer));
    },
  };
}

describe('dispatch', () => {
  test('[DISP-BUS-U01] a valid input reaches the handler and its output comes back', async () => {
    const seen: unknown[] = [];
    const result = await dispatch(handlerAnswering({ title: 'Gênesis' }, seen), { id: '1' });
    expect(result).toStrictEqual({ ok: true, value: { title: 'Gênesis' } });
    expect(seen).toStrictEqual([{ id: '1' }]);
  });

  test('[DISP-BUS-U02] an invalid input never reaches the handler', async () => {
    const seen: unknown[] = [];
    const result = await dispatch(handlerAnswering({ title: 'x' }, seen), { id: 1 });
    expect(result).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Invalid input: expected string, received number',
      },
    });
    expect(seen).toStrictEqual([]);
  });

  test('[DISP-BUS-U03] an input that is not an object is described at the root', async () => {
    const result = await dispatch(handlerAnswering({ title: 'x' }), 'texto');
    expect(result).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: '(raiz): Invalid input: expected object, received string',
      },
    });
  });

  test('[DISP-BUS-U04] an output outside the contract is refused', async () => {
    const result = await dispatch(handlerAnswering({ title: 7, extra: true }), { id: '1' });
    expect(result).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-output',
        message:
          'title: Invalid input: expected string, received number; (raiz): Unrecognized key: "extra"',
      },
    });
  });

  test('[DISP-BUS-U05] a failure of the handler comes back as it is', async () => {
    const handler: Handler = {
      contract: contract.read,
      handle: () => Promise.resolve(fail({ code: 'not-found', message: 'Nada aqui.' })),
    };
    expect(await dispatch(handler, { id: '1' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Nada aqui.' },
    });
  });
});
