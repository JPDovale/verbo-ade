import { describe, expect, test } from 'vitest';
import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { HarnessesService } from '../services/harnesses.service';
import { RuntimeService } from '../services/runtime.service';
import { HarnessesHandler } from './harnesses.handler';

function handler(): HarnessesHandler {
  return new HarnessesHandler(
    new HarnessesService(
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
    ),
  );
}

describe('HarnessesHandler (contract)', () => {
  test('[CNHRNH-CTR-U01] serves the harnesses operation of the connections contract', () => {
    expect(handler().contract).toBe(connectionsContract.harnesses);
  });

  test('[CNHRNH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const answer = await dispatch(handler(), {});
    expect(answer).toStrictEqual({ ok: true, value: { harnesses: [...HarnessMock.harnesses] } });
    expect(connectionsContract.harnesses.output.safeParse(answer.ok && answer.value).success).toBe(
      true,
    );
  });
});
