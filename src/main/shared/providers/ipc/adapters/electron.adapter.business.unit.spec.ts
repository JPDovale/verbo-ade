import { z } from 'zod';
import { describe, expect, test } from 'vitest';
import { defineContract } from '../../../../../shared/kernel/contract';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Handler } from '../../../../../shared/kernel/handler';
import type { Relay } from '../ipc.provider';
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

  test('[ELEC-BUS-U04] the relayed operations answer on their channels, after the local ones', async () => {
    const { registrar, listeners } = recorder();
    const forwarded: unknown[] = [];
    const relay: Relay = {
      operations: [contract.read],
      forward: (channel, input) => {
        forwarded.push({ channel, input });
        return Promise.resolve(ok('remoto'));
      },
    };
    const served = new ElectronAdapter(registrar).serve([answering(contract.list, ['a'])], relay);
    expect(served).toStrictEqual({ ok: true, value: { channels: ['notes:list', 'notes:read'] } });
    expect(await listeners.get('notes:read')?.(null, { id: '7' })).toStrictEqual({
      ok: true,
      value: 'remoto',
    });
    expect(forwarded).toStrictEqual([{ channel: 'notes:read', input: { id: '7' } }]);
  });

  test('[ELEC-BUS-U05] a relayed call is checked against the contract on both sides', async () => {
    const { registrar, listeners } = recorder();
    const forwarded: unknown[] = [];
    const relay: Relay = {
      operations: [contract.read, contract.list],
      forward: (channel, input) => {
        forwarded.push({ channel, input });
        return Promise.resolve(ok(42));
      },
    };
    new ElectronAdapter(registrar).serve([], relay);
    expect(await listeners.get('notes:read')?.(null, {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Invalid input: expected string, received undefined',
      },
    });
    expect(forwarded).toStrictEqual([]);
    expect(await listeners.get('notes:list')?.(null, {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-output',
        message: '(raiz): Invalid input: expected array, received number',
      },
    });
  });

  test('[ELEC-BUS-U06] the failure of the relay comes back as it is', async () => {
    const { registrar, listeners } = recorder();
    const relay: Relay = {
      operations: [contract.list],
      forward: () => Promise.resolve(fail({ code: 'server-offline', message: 'fora' })),
    };
    new ElectronAdapter(registrar).serve([], relay);
    expect(await listeners.get('notes:list')?.(null, {})).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'fora' },
    });
  });

  test('[ELEC-BUS-U07] a relayed channel that a local handler also serves registers nothing', () => {
    const { registrar, listeners } = recorder();
    const relay: Relay = {
      operations: [contract.read],
      forward: () => Promise.resolve(ok('x')),
    };
    expect(
      new ElectronAdapter(registrar).serve([answering(contract.read, 'a')], relay),
    ).toStrictEqual({
      ok: false,
      error: { code: 'repeated-channel', message: 'O canal notes:read tem mais de um handler.' },
    });
    expect(listeners.size).toBe(0);
  });
});
