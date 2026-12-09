import { describe, expect, test } from 'vitest';
import { appImageArgs, SANDBOX_FLAG } from './appimage';

const BOOT =
  "const p=require('node:path');import(require('node:url').pathToFileURL(p.join(p.dirname(process.execPath),'resources','app.asar','out','main','server.js')).href)";

describe('appImageArgs', () => {
  test('[APPIMA-BUS-U01] the command boots the mounted script, after the end of the Node options', () => {
    expect(appImageArgs('serve')).toStrictEqual(['-e', BOOT, '--', '--no-sandbox', 'serve']);
    expect(appImageArgs('install')).toStrictEqual(['-e', BOOT, '--', '--no-sandbox', 'install']);
  });

  test('[APPIMA-BUS-U02] the flag the AppRun looks for is the one the server ignores', () => {
    expect(SANDBOX_FLAG).toBe('--no-sandbox');
    expect(appImageArgs('serve').indexOf(SANDBOX_FLAG)).toBe(3);
  });
});
