import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { RecordedMock } from '../../../shared/providers/desktop/mocks/recorded.mock';
import { ShortcutService } from './shortcut.service';

describe('ShortcutService', () => {
  test('[SHORTC-BUS-U01] asks the system for the shortcut of the app, once', () => {
    const desktop = new RecordedMock();
    expect(new ShortcutService(desktop).execute()).toStrictEqual({ ok: true, value: true });
    expect(desktop.registered).toBe(1);
  });

  test('[SHORTC-BUS-U02] where there is nothing to do it says so', () => {
    const desktop = new RecordedMock(ok(false));
    expect(new ShortcutService(desktop).execute()).toStrictEqual({ ok: true, value: false });
  });

  test('[SHORTC-BUS-U03] a system that refuses the shortcut fails the same way', () => {
    const refused = fail({ code: 'shortcut-failed', message: 'EACCES' });
    expect(new ShortcutService(new RecordedMock(refused)).execute()).toStrictEqual({
      ok: false,
      error: { code: 'shortcut-failed', message: 'EACCES' },
    });
  });
});
