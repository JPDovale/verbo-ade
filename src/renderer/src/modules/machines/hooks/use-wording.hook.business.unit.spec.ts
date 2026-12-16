import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useWording } from './use-wording.hook';

describe('useWording', () => {
  test('[USEW1-BUS-U01] gives the texts of the machines in the language of the interface, and follows it when it changes', async () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useWording());
    expect(result.current.addMachine).toBe('Add a machine');
    expect(result.current.remove('Fazenda')).toBe('Remove Fazenda');
    expect(result.current.copyKey('ana@fazenda')).toBe('ssh-copy-id ana@fazenda');
    await act(() => {
      document.documentElement.lang = 'pt';
      return Promise.resolve();
    });
    expect(result.current.addMachine).toBe('Adicionar máquina');
    expect(result.current.remove('Fazenda')).toBe('Remover Fazenda');
    expect(result.current.serverVersion('0.0.6')).toBe('Servidor 0.0.6');
    expect(result.current.testing('ana@fazenda')).toBe('Testando ana@fazenda pelo ssh…');
    document.documentElement.lang = 'en';
  });

  test('[USEW1-BUS-U02] the commands shown are the same in both languages: they are what the person runs', () => {
    document.documentElement.lang = 'pt';
    const pt = renderHook(() => useWording()).result.current;
    document.documentElement.lang = 'en';
    const en = renderHook(() => useWording()).result.current;
    expect(pt.keysCommand).toBe('ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub');
    expect(en.keysCommand).toBe(pt.keysCommand);
    expect(pt.startServer).toBe('systemctl --user start verbo-ade');
    expect(en.startServer).toBe(pt.startServer);
    expect(pt.connectOnce('-p 2222 ana@fazenda')).toBe('ssh -p 2222 ana@fazenda');
    expect(en.releasesPage).toBe('https://github.com/JPDovale/verbo-ade/releases');
    expect(pt.releasesPage).toBe(en.releasesPage);
  });
});
