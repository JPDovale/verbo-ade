import { describe, expect, test } from 'vitest';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { HarnessesService } from './harnesses.service';
import { RuntimeService } from './runtime.service';

describe('HarnessesService', () => {
  test('[CNHRNS-BUS-U01] answers what each registered harness declares, in the order of the assembly', () => {
    const runtimes = new RuntimeService(new HarnessMock({ harness: 'codex' }), new HarnessMock());
    const answer = new HarnessesService(runtimes).execute();
    expect(answer.ok && answer.value.harnesses.map((harness) => harness.id)).toStrictEqual([
      'codex',
      'claude-code',
    ]);
    expect(answer).toStrictEqual({ ok: true, value: { harnesses: [...runtimes.descriptors] } });
  });

  test('[CNHRNS-BUS-U02] two adapters that declare the same id are one harness: the last one', () => {
    const later = new HarnessMock();
    const runtimes = new RuntimeService(new HarnessMock(), later);
    expect(new HarnessesService(runtimes).execute()).toStrictEqual({
      ok: true,
      value: { harnesses: [later.descriptor] },
    });
    expect(runtimes.execute('claude-code')).toBe(later);
  });
});
