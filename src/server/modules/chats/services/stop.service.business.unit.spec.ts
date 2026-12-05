import { describe, expect, test } from 'vitest';
import { TurnsRepository } from '../repositories/turns.repository';
import { StopService } from './stop.service';

describe('StopService', () => {
  test('[CHSTPS-BUS-U01] stops the running turn of the chat', () => {
    const turns = new TurnsRepository();
    const stopped: string[] = [];
    turns.start('c1');
    turns.bind('c1', () => stopped.push('c1'));
    expect(new StopService(turns).execute('c1')).toStrictEqual({
      ok: true,
      value: { id: 'c1', stopped: true },
    });
    expect(stopped).toStrictEqual(['c1']);
  });

  test('[CHSTPS-BUS-U02] without a running turn nothing is stopped', () => {
    expect(new StopService(new TurnsRepository()).execute('c1')).toStrictEqual({
      ok: true,
      value: { id: 'c1', stopped: false },
    });
  });

  test('[CHSTPS-BUS-U03] stopping refuses the request waiting: a permission is denied, an approval approves nothing', async () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    turns.start('c2');
    const denied = turns.hold('c1', { kind: 'permission', tool: 'Bash', input: 'ls' })?.answer;
    const approval = { kind: 'approval' as const, branch: 'feat/banco', items: ['a [r] m'] };
    const approved = turns.hold('c2', approval)?.answer;
    new StopService(turns).execute('c1');
    new StopService(turns).execute('c2');
    expect(await denied).toStrictEqual({ kind: 'permission', decision: 'deny' });
    expect(await approved).toStrictEqual({ kind: 'approval', approved: [] });
    expect([turns.pending('c1'), turns.pending('c2')]).toStrictEqual([null, null]);
  });

  test('[CHSTPS-BUS-U04] the turns that follow the one stopped stop with it, and theirs too', () => {
    const turns = new TurnsRepository();
    const stopped: string[] = [];
    ['chamou', 'parte', 'neta', 'sozinho'].forEach((chat) => {
      turns.start(chat);
      turns.bind(chat, () => stopped.push(chat));
    });
    turns.follow('chamou', 'parte');
    turns.follow('parte', 'neta');
    new StopService(turns).execute('chamou');
    expect(stopped).toStrictEqual(['chamou', 'parte', 'neta']);
  });
});
