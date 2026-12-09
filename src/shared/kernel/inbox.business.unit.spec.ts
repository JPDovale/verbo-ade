import { describe, expect, test } from 'vitest';
import { Inbox } from './inbox';

describe('Inbox', () => {
  test('[INBOX-BUS-U01] what comes in goes out in order, the reading waits for the next one, and closing ends it', async () => {
    const inbox = new Inbox('primeira');
    const items = inbox.items();
    // Quatro leituras pedidas antes de chegar o resto: as que passam da primeira ficam esperando.
    const reading = Promise.all([items.next(), items.next(), items.next(), items.next()]);
    await Promise.resolve();
    inbox.push('segunda');
    inbox.push('terceira');
    inbox.close();
    expect(await reading).toStrictEqual([
      { value: 'primeira', done: false },
      { value: 'segunda', done: false },
      { value: 'terceira', done: false },
      { value: undefined, done: true },
    ]);
  });

  test('[INBOX-BUS-U02] once closed, nothing else comes in', async () => {
    const inbox = new Inbox<string>();
    inbox.close();
    expect(inbox.push('tarde')).toBe(false);
    expect(await inbox.items().next()).toStrictEqual({ value: undefined, done: true });
  });
});
