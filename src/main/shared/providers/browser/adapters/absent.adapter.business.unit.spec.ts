import { describe, expect, test } from 'vitest';
import { AbsentAdapter } from './absent.adapter';

const UNAVAILABLE = {
  ok: false,
  error: {
    code: 'unavailable',
    message: 'O navegador embutido está indisponível no modo web: ele só existe no app.',
  },
};

const EMPTY = { ok: true, value: { tabs: [], active: null, driven: 0 } };

describe('AbsentAdapter', () => {
  test('[ABSENT-BUS-U01] there is no tab, and placing a tab in the area has nothing to do', () => {
    const browser = new AbsentAdapter();
    expect(browser.state()).toStrictEqual(EMPTY);
    expect(browser.place()).toStrictEqual(EMPTY);
    expect(browser.state()).toStrictEqual(EMPTY);
    expect(browser.watch()).toStrictEqual({ ok: true, value: true });
  });

  test('[ABSENT-BUS-U02] opening, selecting, closing or moving a tab is refused as unavailable', async () => {
    const browser = new AbsentAdapter();
    expect(browser.open()).toStrictEqual(UNAVAILABLE);
    expect(browser.select()).toStrictEqual(UNAVAILABLE);
    expect(browser.close()).toStrictEqual(UNAVAILABLE);
    expect(browser.go()).toStrictEqual(UNAVAILABLE);
    expect(await browser.perform()).toStrictEqual(UNAVAILABLE);
  });
});
