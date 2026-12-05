import { describe, expect, test } from 'vitest';
import { WindowsInstallerAdapter } from './windows-installer.adapter';

describe('WindowsInstallerAdapter', () => {
  test('[WININS-BUS-U01] the installer already made the shortcut: there is nothing to register', () => {
    expect(new WindowsInstallerAdapter().register()).toStrictEqual({ ok: true, value: false });
  });
});
