import { z } from 'zod';
import { describe, expect, test } from 'vitest';
import { defineContract } from '../../../../../shared/kernel/contract';
import { ok } from '../../../../../shared/kernel/result';
import type { Handler } from '../../../ipc/handler';
import { ElectronAdapter, type IpcRegistrar } from './electron.adapter';

const contract = defineContract('notes', {
  read: { input: z.strictObject({ id: z.string() }), output: z.string() },
  list: { input: z.strictObject({}), output: z.array(z.string()) },
});

function answering(operation: Handler['contract'], value: unknown): Handler {
  return { contract: operation, handle: () => Promise.resolve(ok(value)) };
}

type Listener = Parameters<IpcRegistrar['handle']>[1];

function recorder(): { registrar: IpcRegistrar; listeners: Map<string, Listener> } {
  const listeners = new Map<string, Listener>();
  return {
    registrar: { handle: (channel, listener) => listeners.set(channel, listener) },
    listeners,
  };
}

describe('ElectronAdapter', () => {
  test('[ELEC-BUS-U01] each handler answers on the channel of its operation', async () => {
    const { registrar, listeners } = recorder();
    const served = new ElectronAdapter(registrar).serve([
      answering(contract.read, 'Êxodo'),
      answering(contract.list, ['a']),
    ]);
    expect(served).toStrictEqual({ ok: true, value: { channels: ['notes:read', 'notes:list'] } });
    expect([...listeners.keys()]).toStrictEqual(['notes:read', 'notes:list']);
    expect(await listeners.get('notes:read')?.(null, { id: '1' })).toStrictEqual({
      ok: true,
      value: 'Êxodo',
    });
  });

  test('[ELEC-BUS-U02] the input is validated before the handler (dispatch)', async () => {
    const { registrar, listeners } = recorder();
    new ElectronAdapter(registrar).serve([answering(contract.read, 'x')]);
    expect(await listeners.get('notes:read')?.(null, {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Invalid input: expected string, received undefined',
      },
    });
  });

  test('[ELEC-BUS-U03] two handlers on the same channel register nothing', () => {
    const { registrar, listeners } = recorder();
    const served = new ElectronAdapter(registrar).serve([
      answering(contract.read, 'a'),
      answering(contract.list, []),
      answering(contract.read, 'b'),
    ]);
    expect(served).toStrictEqual({
      ok: false,
      error: { code: 'repeated-channel', message: 'O canal notes:read tem mais de um handler.' },
    });
    expect(listeners.size).toBe(0);
  });
});
