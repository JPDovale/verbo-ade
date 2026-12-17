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
    expect(pt.keysCommand('/etc/ssh/ssh_host_ed25519_key.pub')).toBe(
      'ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub',
    );
    expect(en.keysCommand('/etc/ssh/ssh_host_rsa_key.pub')).toBe(
      pt.keysCommand('/etc/ssh/ssh_host_rsa_key.pub'),
    );
    expect(pt.startServer).toBe('systemctl --user start verbo-ade');
    expect(en.startServer).toBe(pt.startServer);
    expect(pt.connectOnce('-p 2222 ana@fazenda')).toBe('ssh -p 2222 ana@fazenda');
    expect(en.releasesPage).toBe('https://github.com/JPDovale/verbo-ade/releases');
    expect(pt.releasesPage).toBe(en.releasesPage);
  });

  test('[USEW1-BUS-U03] the two languages say the same about a key to check, a server of another version and a machine with no connection', () => {
    document.documentElement.lang = 'pt';
    const pt = renderHook(() => useWording()).result.current;
    document.documentElement.lang = 'en';
    const en = renderHook(() => useWording()).result.current;
    expect(Object.keys(pt.trustErrors)).toStrictEqual([
      'host-key-changed',
      'unreachable',
      'unreadable-keys',
      'trust-failed',
    ]);
    expect(Object.keys(en.trustErrors)).toStrictEqual(Object.keys(pt.trustErrors));
    expect(pt.keysCommandAny).toBe(en.keysCommandAny);
    expect(pt.checkTitle('Fazenda')).toBe('Conferir a chave de Fazenda');
    expect(en.checkTitle('Fazenda')).toBe('Check the key of Fazenda');
    expect(pt.outdated('0.0.5', '0.0.6')).toBe(
      'O servidor de lá é da versão 0.0.5; o desta máquina, da 0.0.6. Para atualizar o de lá, instale o pacote novo nela:',
    );
    expect(en.outdated('0.0.5', '0.0.6')).toBe(
      'The server there is version 0.0.5; the one of this machine, 0.0.6. To update the one there, install the new package on it:',
    );
    expect(pt.downTitle('Fazenda')).toBe('Sem conexão com Fazenda');
    expect(en.downTitle('Fazenda')).toBe('No connection to Fazenda');
    expect(pt.advice.untrusted).toBe(
      'A chave desta máquina não é conhecida por este app, ou mudou. Confira a chave para voltar a conectar.',
    );
    expect(en.advice.untrusted).toBe(
      'The key of this machine is not known to this app, or it changed. Check the key to connect again.',
    );
  });
});
