import { describe, expect, test } from 'vitest';
import { ScriptedMock as ClaudeMock } from '../../../shared/providers/claude-code/mocks/scripted.mock';
import { ScriptedMock as CodexMock } from '../../../shared/providers/codex/mocks/scripted.mock';
import { RuntimeService } from './runtime.service';

describe('RuntimeService', () => {
  test('[CNRUNS-BUS-U01] a codex account runs on the codex', () => {
    const codex = new CodexMock();
    expect(new RuntimeService(new ClaudeMock(), codex).execute('codex')).toBe(codex);
  });

  test('[CNRUNS-BUS-U02] a claude-code account runs on the claude code', () => {
    const claude = new ClaudeMock();
    expect(new RuntimeService(claude, new CodexMock()).execute('claude-code')).toBe(claude);
  });
});
