import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { BrowserCommand } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock as ScriptedBrowser } from '../../../shared/providers/browser/mocks/scripted.mock';
import { ScriptedMock as ScriptedLink } from '../../../shared/providers/link/mocks/scripted.mock';
import { InstantMock } from '../../../shared/providers/timer/mocks/instant.mock';
import { PilotService } from './pilot.service';

const COMMAND: BrowserCommand = {
  id: 'loja-t1',
  owner: { chat: 'loja', title: 'Conferir a loja' },
  action: { kind: 'navigate', to: 'localhost:5173' },
};
const STATE = { tabs: [], active: null, driven: 0 };

describe('PilotService', () => {
  test('[PILOT-BUS-U01] offers itself, serves the command in the browser and answers the server with the reply', async () => {
    const link = new ScriptedLink({
      replies: {
        'browser:wait': [ok(COMMAND)],
        'browser:answer': [ok({ delivered: true })],
      },
    });
    const browser = new ScriptedBrowser(STATE, ok({ text: 'Carregou: http://localhost:5173/' }));
    const timer = new InstantMock();
    const served: Promise<void>[] = [];
    const round = await new PilotService(link, browser, timer).execute('ui-7', (done) =>
      served.push(done),
    );
    await Promise.all(served);
    expect(round).toStrictEqual({ ok: true, value: 'served' });
    expect(browser.commands).toStrictEqual([COMMAND]);
    expect(link.calls).toStrictEqual([
      ['call', 'browser:wait', { pilot: 'ui-7' }],
      [
        'call',
        'browser:answer',
        { id: 'loja-t1', reply: { text: 'Carregou: http://localhost:5173/' } },
      ],
    ]);
    expect(timer.sleeps).toStrictEqual([]);
  });

  test('[PILOT-BUS-U02] a wait without a command is an idle round, with nothing served', async () => {
    const link = new ScriptedLink({ replies: { 'browser:wait': [ok(null)] } });
    const browser = new ScriptedBrowser(STATE);
    const timer = new InstantMock();
    expect(await new PilotService(link, browser, timer).execute('ui-7')).toStrictEqual({
      ok: true,
      value: 'idle',
    });
    expect(browser.commands).toStrictEqual([]);
    expect(timer.sleeps).toStrictEqual([]);
  });

  test('[PILOT-BUS-U03] without the server, or with an answer it cannot read, it waits a little before the next round', async () => {
    const link = new ScriptedLink({
      replies: {
        'browser:wait': [fail({ code: 'server-offline', message: 'Fora do ar.' }), ok(7)],
      },
    });
    const browser = new ScriptedBrowser(STATE);
    const timer = new InstantMock();
    const pilot = new PilotService(link, browser, timer);
    expect(await pilot.execute('ui-7')).toStrictEqual({ ok: true, value: 'offline' });
    expect(await pilot.execute('ui-7')).toStrictEqual({ ok: true, value: 'offline' });
    expect(timer.sleeps).toStrictEqual([2000, 2000]);
    expect(browser.commands).toStrictEqual([]);
  });

  test('[PILOT-BUS-U04] a browser that fails still answers, with the reason as text', async () => {
    const link = new ScriptedLink({
      replies: { 'browser:wait': [ok(COMMAND)], 'browser:answer': [ok({ delivered: false })] },
    });
    const browser = new ScriptedBrowser(STATE, fail({ code: 'crashed', message: 'a página caiu' }));
    const served: Promise<void>[] = [];
    await new PilotService(link, browser, new InstantMock()).execute('ui-7', (done) =>
      served.push(done),
    );
    await Promise.all(served);
    expect(link.calls.at(-1)).toStrictEqual([
      'call',
      'browser:answer',
      { id: 'loja-t1', reply: { text: 'O navegador falhou: a página caiu' } },
    ]);
  });
});
