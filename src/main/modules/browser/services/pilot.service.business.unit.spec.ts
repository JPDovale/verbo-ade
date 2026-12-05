import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { BrowserCommand } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock as ScriptedBrowser } from '../../../shared/providers/browser/mocks/scripted.mock';
import { ScriptedMock as ScriptedLink } from '../../../shared/providers/link/mocks/scripted.mock';
import { PilotService } from './pilot.service';

const COMMAND: BrowserCommand = {
  id: 'loja-t1',
  owner: { chat: 'loja', title: 'Conferir a loja' },
  action: { kind: 'navigate', to: 'localhost:5173' },
};
const STATE = { tabs: [], active: null, driven: 0 };

describe('PilotService', () => {
  test('[PILOT-BUS-U01] serves the command sent to it in the browser and answers the server with the reply', async () => {
    const link = new ScriptedLink({ replies: { 'browser:answer': [ok({ delivered: true })] } });
    const browser = new ScriptedBrowser(STATE, ok({ text: 'Carregou: http://localhost:5173/' }));
    const round = await new PilotService(link, browser).execute('ui-7', {
      pilot: 'ui-7',
      command: COMMAND,
    });
    expect(round).toStrictEqual({ ok: true, value: 'served' });
    expect(browser.commands).toStrictEqual([COMMAND]);
    expect(link.calls).toStrictEqual([
      [
        'call',
        'browser:answer',
        { id: 'loja-t1', reply: { text: 'Carregou: http://localhost:5173/' } },
      ],
    ]);
  });

  test('[PILOT-BUS-U02] a command for another interface is left aside, with nothing served', async () => {
    const link = new ScriptedLink();
    const browser = new ScriptedBrowser(STATE);
    expect(
      await new PilotService(link, browser).execute('ui-7', { pilot: 'ui-8', command: COMMAND }),
    ).toStrictEqual({ ok: true, value: 'ignored' });
    expect(browser.commands).toStrictEqual([]);
    expect(link.calls).toStrictEqual([]);
  });

  test('[PILOT-BUS-U03] a notice it cannot read is left aside; one with a field it does not know is served', async () => {
    const link = new ScriptedLink({ replies: { 'browser:answer': [ok({ delivered: true })] } });
    const browser = new ScriptedBrowser(STATE, ok({ text: 'ok' }));
    const pilot = new PilotService(link, browser);
    expect(await pilot.execute('ui-7', 7)).toStrictEqual({ ok: true, value: 'ignored' });
    expect(
      await pilot.execute('ui-7', { pilot: 'ui-7', command: { ...COMMAND, priority: 1 } }),
    ).toStrictEqual({ ok: true, value: 'served' });
    expect(browser.commands).toStrictEqual([COMMAND]);
  });

  test('[PILOT-BUS-U04] a browser that fails still answers, with the reason as text', async () => {
    const link = new ScriptedLink({ replies: { 'browser:answer': [ok({ delivered: false })] } });
    const browser = new ScriptedBrowser(STATE, fail({ code: 'crashed', message: 'a página caiu' }));
    await new PilotService(link, browser).execute('ui-7', { pilot: 'ui-7', command: COMMAND });
    expect(link.calls.at(-1)).toStrictEqual([
      'call',
      'browser:answer',
      { id: 'loja-t1', reply: { text: 'O navegador falhou: a página caiu' } },
    ]);
  });
});
