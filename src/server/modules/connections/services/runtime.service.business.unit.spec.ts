import { describe, expect, test } from 'vitest';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from './runtime.service';

describe('RuntimeService', () => {
  test('[CNRUNS-BUS-U01] a codex account runs on the codex', () => {
    const codex = new HarnessMock();
    expect(new RuntimeService(new HarnessMock(), codex).execute('codex')).toBe(codex);
  });

  test('[CNRUNS-BUS-U02] a claude-code account runs on the claude code', () => {
    const claude = new HarnessMock();
    expect(new RuntimeService(claude, new HarnessMock()).execute('claude-code')).toBe(claude);
  });
});
