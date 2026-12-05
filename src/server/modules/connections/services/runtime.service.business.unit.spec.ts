import { describe, expect, test } from 'vitest';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from './runtime.service';

describe('RuntimeService', () => {
  test('[CNRUNS-BUS-U01] a codex account runs on the codex', () => {
    const codex = new HarnessMock({ harness: 'codex' });
    expect(new RuntimeService(new HarnessMock(), codex).execute('codex')).toBe(codex);
  });

  test('[CNRUNS-BUS-U02] a claude-code account runs on the claude code', () => {
    const claude = new HarnessMock();
    expect(
      new RuntimeService(claude, new HarnessMock({ harness: 'codex' })).execute('claude-code'),
    ).toBe(claude);
  });

  test('[CNRUNS-BUS-U03] an id no adapter declares has no harness', () => {
    expect(
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })).execute(
        'gemini',
      ),
    ).toBe(undefined);
  });

  test('[CNRUNS-BUS-U04] the descriptors are those the adapters declare, in the order they were given', () => {
    const codex = new HarnessMock({ harness: 'codex' });
    const claude = new HarnessMock();
    expect(new RuntimeService(codex, claude).descriptors).toStrictEqual([
      codex.descriptor,
      claude.descriptor,
    ]);
  });
});
