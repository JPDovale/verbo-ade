import { describe, expect, test } from 'vitest';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { HarnessesService } from '../services/harnesses.service';
import { RuntimeService } from '../services/runtime.service';
import { HarnessesHandler } from './harnesses.handler';

describe('HarnessesHandler', () => {
  test('[CNHRNH-BUS-U01] answers the harnesses the service lists', async () => {
    const handler = new HarnessesHandler(
      new HarnessesService(
        new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
      ),
    );
    expect(await handler.handle({})).toStrictEqual({
      ok: true,
      value: { harnesses: [...HarnessMock.harnesses] },
    });
  });
});
