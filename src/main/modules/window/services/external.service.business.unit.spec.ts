import { describe, expect, test } from 'vitest';
import { RecordedMock } from '../../../shared/providers/opener/mocks/recorded.mock';
import { ExternalService } from './external.service';

describe('ExternalService', () => {
  test('[EXTERN-BUS-U01] a web page is handed to the system', async () => {
    const opener = new RecordedMock();
    const external = new ExternalService(opener);
    expect(await external.execute('https://example.com/docs?a=1#b')).toStrictEqual({
      ok: true,
      value: true,
    });
    expect(await external.execute('http://127.0.0.1:5173/')).toStrictEqual({
      ok: true,
      value: true,
    });
    expect(await external.execute('HTTPS://EXAMPLE.COM/')).toStrictEqual({ ok: true, value: true });
    expect(opener.opened).toStrictEqual([
      'https://example.com/docs?a=1#b',
      'http://127.0.0.1:5173/',
      'https://example.com/',
    ]);
  });

  test('[EXTERN-BUS-U02] any other scheme is denied, and nothing is opened', async () => {
    const opener = new RecordedMock();
    const external = new ExternalService(opener);
    const denied = await Promise.all(
      [
        'file:///etc/passwd',
        'smb://servidor/pasta',
        'javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'vscode://file/etc/passwd',
        'ms-msdt:/id PCWDiagnostic',
        'mailto:ana@example.com',
        'ftp://example.com/x',
        'about:blank',
      ].map((url) => external.execute(url)),
    );
    expect(denied).toStrictEqual(Array.from({ length: 9 }, () => ({ ok: true, value: false })));
    expect(opener.opened).toStrictEqual([]);
  });

  test('[EXTERN-BUS-U03] a text that is not an address is denied', async () => {
    const opener = new RecordedMock();
    const external = new ExternalService(opener);
    expect(await external.execute('')).toStrictEqual({ ok: true, value: false });
    expect(await external.execute('example.com')).toStrictEqual({ ok: true, value: false });
    expect(await external.execute('/etc/passwd')).toStrictEqual({ ok: true, value: false });
    expect(opener.opened).toStrictEqual([]);
  });

  test('[EXTERN-BUS-U05] what reaches the system is the address as it was read, never the raw text', async () => {
    const opener = new RecordedMock();
    const external = new ExternalService(opener);
    expect(await external.execute(' ht\ntps://example.com/a b ')).toStrictEqual({
      ok: true,
      value: true,
    });
    expect(await external.execute('fi\tle:///etc/passwd')).toStrictEqual({
      ok: true,
      value: false,
    });
    expect(opener.opened).toStrictEqual(['https://example.com/a%20b']);
  });

  test('[EXTERN-BUS-U04] the failure of the system comes back as it is', async () => {
    const failure = { code: 'open-failed', message: 'sem navegador' };
    expect(
      await new ExternalService(new RecordedMock(failure)).execute('https://example.com/'),
    ).toStrictEqual({ ok: false, error: failure });
  });
});
