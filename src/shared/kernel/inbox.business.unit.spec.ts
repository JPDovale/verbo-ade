import { describe, expect, test } from 'vitest';
import { Inbox } from './inbox';

describe('Inbox', () => {
  test('[INBOX-BUS-U01] what comes in goes out in order, the reading waits for the next one, and closing ends it', async () => {
    const inbox = new Inbox('primeira');
    const read: string[] = [];
    const reading = (async () => {
      for await (const item of inbox.items()) read.push(item);
    })();
    await Promise.resolve();
    inbox.push('segunda');
    inbox.push('terceira');
    inbox.close();
    await reading;
    expect(read).toStrictEqual(['primeira', 'segunda', 'terceira']);
  });

  test('[INBOX-BUS-U02] once closed, nothing else comes in', async () => {
    const inbox = new Inbox<string>();
    inbox.close();
    expect(inbox.push('tarde')).toBe(false);
    const read: string[] = [];
    for await (const item of inbox.items()) read.push(item);
    expect(read).toStrictEqual([]);
  });
});
