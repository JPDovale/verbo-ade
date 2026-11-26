import { z } from 'zod';
import { describe, expect, test } from 'vitest';
import { defineContract } from './contract';

const input = z.strictObject({ id: z.string() });
const output = z.number();

describe('defineContract', () => {
  test('[CONTR-BUS-U01] each operation gets the channel <namespace>:<operation> and keeps its schemas', () => {
    const contract = defineContract('notes', { read: { input, output } });
    expect(contract).toStrictEqual({ read: { channel: 'notes:read', input, output } });
  });

  test('[CONTR-BUS-U02] every operation of the contract is defined', () => {
    const contract = defineContract('notes', {
      read: { input, output },
      remove: { input, output },
    });
    expect(Object.keys(contract)).toStrictEqual(['read', 'remove']);
    expect(contract.remove.channel).toBe('notes:remove');
  });
});
