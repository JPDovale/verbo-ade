import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { RemoteProbe } from '../../../../../shared/schemas/remote.schema';
import type { Link } from '../hooks/use-link.hook';
import { OutcomeComponent } from './outcome.component';

const FINGERPRINT = `SHA256:${'A'.repeat(43)}`;
const server = { id: 'srv-2', name: 'fazenda', version: '0.0.6', build: 'abc' };

/** O resultado de um teste, com o desfecho dado e o resto vazio. */
function probeOf(outcome: RemoteProbe['outcome'], extra: Partial<RemoteProbe> = {}): RemoteProbe {
  return { outcome, detail: '', keys: [], changed: false, server: null, ...extra };
}

/** O fluxo de ligar, com cada ação anotada. */
function linkOf(extra: Partial<Link> = {}) {
  const done: string[] = [];
  const link: Link = {
    flow: { step: 'address' },
    draft: { name: 'Fazenda', host: 'fazenda.local', user: 'ana', port: '' },
    invalid: [],
    address: 'ana@fazenda.local',
    error: undefined,
    trustFailure: undefined,
    refused: false,
    checking: undefined,
    start: () => done.push('start'),
    close: () => done.push('close'),
    edit: () => done.push('edit'),
    back: () => done.push('back'),
    test: () => done.push('test'),
    trust: () => done.push('trust'),
    add: () => done.push('add'),
    check: () => done.push('check'),
    reconnect: () => done.push('reconnect'),
    ...extra,
  };
  return { link, done };
}

/** Os nomes dos botões à mostra, na ordem. */
function buttonsOf(container: HTMLElement): (string | null)[] {
  return within(container)
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label') ?? button.textContent);
}

/** Os comandos mostrados, na ordem (os blocos de código, menos o da impressão digital). */
function commandsOf(container: HTMLElement): (string | null)[] {
  return Array.from(container.querySelectorAll('pre'), (block) => block.textContent).filter(
    (text) => !String(text).startsWith('SHA256:'),
  );
}

/** A classe do bloco de código (um comando, a impressão digital): quebra de linha e dá para selecionar. */
const BLOCK =
  'max-h-80 overflow-auto rounded-md bg-chrome px-3 py-2 font-mono text-xs break-all whitespace-pre-wrap text-muted select-text';

describe('OutcomeComponent', () => {
  test('[OUTCOM-BUS-U01] ready says who answered, by name and version, and the next step is adding the machine', () => {
    document.documentElement.lang = 'en';
    const { link, done } = linkOf();
    const { container } = render(
      <OutcomeComponent busy={false} link={link} probe={probeOf('ready', { server })} />,
    );
    const view = within(container);
    expect(view.getByText('The server answered: fazenda, version 0.0.6.').tagName).toBe('P');
    expect(buttonsOf(container)).toStrictEqual(['Change the address', 'Add']);
    fireEvent.click(view.getByText('Add'));
    fireEvent.click(view.getByText('Change the address'));
    expect(done).toStrictEqual(['add', 'back']);
  });

  test('[OUTCOM-BUS-U02] an unknown key shows the fingerprints in code letters with their type, the command to see them on the machine, and the button to trust, which waits while busy', () => {
    document.documentElement.lang = 'en';
    const { link, done } = linkOf();
    const probe = probeOf('untrusted', {
      detail: 'Host key verification failed.',
      keys: [{ type: 'ssh-ed25519', fingerprint: FINGERPRINT }],
    });
    const { container, rerender } = render(
      <OutcomeComponent busy={false} link={link} probe={probe} />,
    );
    const view = within(container);
    expect(view.getByText('Check the key of this machine').tagName).toBe('P');
    expect(view.getByText(FINGERPRINT).className).toBe(BLOCK);
    expect(view.getByText('ssh-ed25519').className).toBe('text-xs text-faint');
    expect(commandsOf(container)).toStrictEqual([
      'ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub',
    ]);
    expect(view.getByText('Host key verification failed.').className).toBe(
      'text-xs text-faint font-mono',
    );
    expect(buttonsOf(container)).toStrictEqual([
      'Copy the command',
      'Change the address',
      'Test again',
      'Trust this machine',
    ]);
    fireEvent.click(view.getByText('Trust this machine'));
    fireEvent.click(view.getByText('Test again'));
    expect(done).toStrictEqual(['trust', 'test']);
    rerender(<OutcomeComponent busy link={link} probe={probe} />);
    expect(view.getByText('Trust this machine').hasAttribute('disabled')).toBe(true);
  });

  test('[OUTCOM-BUS-U03] a key that changed is a strong warning with no way to trust from here; a machine that showed another key just then says nothing was saved', () => {
    document.documentElement.lang = 'en';
    const keys = [{ type: 'ssh-ed25519', fingerprint: FINGERPRINT }];
    const changed = render(
      <OutcomeComponent
        busy={false}
        link={linkOf().link}
        probe={probeOf('untrusted', { keys, changed: true })}
      />,
    );
    expect(within(changed.container).getByText(/^The key of this machine CHANGED/).className).toBe(
      'text-sm text-danger',
    );
    expect(buttonsOf(changed.container)).toStrictEqual(['Change the address', 'Test again']);
    expect(within(changed.container).getByText(FINGERPRINT).tagName).toBe('PRE');
    const refused = render(
      <OutcomeComponent
        busy={false}
        link={linkOf({ refused: true }).link}
        probe={probeOf('untrusted', { keys })}
      />,
    );
    expect(
      within(refused.container).getByText(
        'The machine showed another key just now, so nothing was saved. Test again.',
      ).className,
    ).toBe('text-xs text-danger');
  });

  test('[OUTCOM-BUS-U04] keys that cannot be read from here ask to connect once from the terminal, with the address in the command', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <OutcomeComponent busy={false} link={linkOf().link} probe={probeOf('untrusted')} />,
    );
    expect(commandsOf(container)).toStrictEqual(['ssh ana@fazenda.local']);
    expect(buttonsOf(container)).toStrictEqual([
      'Copy the command',
      'Change the address',
      'Test again',
    ]);
  });

  test('[OUTCOM-BUS-U05] without access, without the server or with it stopped, the command to run is in a block that copies, in Portuguese too', () => {
    document.documentElement.lang = 'pt';
    const link = linkOf().link;
    const denied = render(
      <OutcomeComponent busy={false} link={link} probe={probeOf('unauthorized')} />,
    );
    expect(
      within(denied.container).getByText('O ssh não aceitou nenhuma chave deste aparelho').tagName,
    ).toBe('P');
    expect(commandsOf(denied.container)).toStrictEqual(['ssh-copy-id ana@fazenda.local']);
    const missing = render(
      <OutcomeComponent busy={false} link={link} probe={probeOf('missing')} />,
    );
    expect(commandsOf(missing.container)).toStrictEqual([
      'tar -xzf verbo-ade-server-<versão>-linux-x64.tar.gz\ncd verbo-ade-server\n./install.sh',
    ]);
    expect(
      within(missing.container)
        .getByText('Baixar o pacote na página de releases')
        .getAttribute('href'),
    ).toBe('https://github.com/JPDovale/verbo-ade/releases');
    const stopped = render(
      <OutcomeComponent busy={false} link={link} probe={probeOf('stopped')} />,
    );
    expect(commandsOf(stopped.container)).toStrictEqual(['systemctl --user start verbo-ade']);
    expect(buttonsOf(stopped.container)).toStrictEqual([
      'Copiar o comando',
      'Mudar o endereço',
      'Testar de novo',
    ]);
    document.documentElement.lang = 'en';
  });

  test('[OUTCOM-BUS-U06] offline and incompatible say what to check, with what ssh said discreet below and a failed call in red', () => {
    document.documentElement.lang = 'en';
    const offline = render(
      <OutcomeComponent
        busy={false}
        link={linkOf({ error: 'Could not save.' }).link}
        probe={probeOf('offline', {
          detail: 'ssh: connect to host fazenda.local port 22: timed out',
        })}
      />,
    );
    const view = within(offline.container);
    expect(view.getByText('The machine did not answer').tagName).toBe('P');
    expect(
      view.getByText('Check the address, the port and the network, and test again.').className,
    ).toBe('text-xs text-muted');
    expect(view.getByText('ssh: connect to host fazenda.local port 22: timed out').className).toBe(
      'text-xs text-faint font-mono',
    );
    expect(view.getByText('Could not save.').className).toBe('text-xs text-danger');
    expect(commandsOf(offline.container)).toStrictEqual([]);
    const other = render(
      <OutcomeComponent busy={false} link={linkOf().link} probe={probeOf('incompatible')} />,
    );
    expect(
      within(other.container).getByText('The server there speaks another version').tagName,
    ).toBe('P');
    expect(buttonsOf(other.container)).toStrictEqual(['Change the address', 'Test again']);
  });

  test('[OUTCOM-BUS-U07] ready without knowing who answered still lets the machine be added', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <OutcomeComponent busy link={linkOf().link} probe={probeOf('ready')} />,
    );
    expect(within(container).getByText('The server answered.').tagName).toBe('P');
    expect(within(container).getByText('Add').hasAttribute('disabled')).toBe(true);
  });

  test('[OUTCOM-BUS-U08] the one key shown comes with its type, and the command to see it on the machine reads the file of that same type; a type with no known file gets the command that shows every key', () => {
    document.documentElement.lang = 'en';
    const link = linkOf().link;
    const ecdsa = render(
      <OutcomeComponent
        busy={false}
        link={link}
        probe={probeOf('untrusted', {
          keys: [{ type: 'ecdsa-sha2-nistp256', fingerprint: FINGERPRINT }],
        })}
      />,
    );
    expect(commandsOf(ecdsa.container)).toStrictEqual([
      'ssh-keygen -lf /etc/ssh/ssh_host_ecdsa_key.pub',
    ]);
    expect(within(ecdsa.container).getByText('ecdsa-sha2-nistp256').className).toBe(
      'text-xs text-faint',
    );
    expect(
      within(ecdsa.container).getByText(
        'Before trusting, run this command on the machine itself and see if the fingerprint is the same:',
      ).className,
    ).toBe('text-xs text-muted');
    const rsa = render(
      <OutcomeComponent
        busy={false}
        link={link}
        probe={probeOf('untrusted', { keys: [{ type: 'ssh-rsa', fingerprint: FINGERPRINT }] })}
      />,
    );
    expect(commandsOf(rsa.container)).toStrictEqual([
      'ssh-keygen -lf /etc/ssh/ssh_host_rsa_key.pub',
    ]);
    const other = render(
      <OutcomeComponent
        busy={false}
        link={link}
        probe={probeOf('untrusted', {
          keys: [{ type: 'sk-ssh-ed25519@openssh.com', fingerprint: FINGERPRINT }],
        })}
      />,
    );
    expect(commandsOf(other.container)).toStrictEqual([
      'for f in /etc/ssh/ssh_host_*_key.pub; do ssh-keygen -lf "$f"; done',
    ]);
    expect(buttonsOf(other.container).at(-1)).toBe('Trust this machine');
  });

  test('[OUTCOM-BUS-U09] only the first key shows, whatever the test brought: the one the trust will send', () => {
    document.documentElement.lang = 'en';
    const OTHER = `SHA256:${'B'.repeat(43)}`;
    const { container } = render(
      <OutcomeComponent
        busy={false}
        link={linkOf().link}
        probe={probeOf('untrusted', {
          keys: [
            { type: 'ssh-ed25519', fingerprint: FINGERPRINT },
            { type: 'ssh-rsa', fingerprint: OTHER },
          ],
        })}
      />,
    );
    expect(within(container).getByText(FINGERPRINT).tagName).toBe('PRE');
    expect(within(container).queryByText(OTHER)).toBe(null);
    expect(commandsOf(container)).toStrictEqual([
      'ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub',
    ]);
  });

  test('[OUTCOM-BUS-U10] a key that changed has its own title, not the one of a key never seen, and the warning says where the old one may be kept, in both languages', () => {
    const probe = probeOf('untrusted', {
      keys: [{ type: 'ssh-ed25519', fingerprint: FINGERPRINT }],
      changed: true,
    });
    document.documentElement.lang = 'en';
    const en = within(
      render(<OutcomeComponent busy={false} link={linkOf().link} probe={probe} />).container,
    );
    expect(en.getByText('The key of this machine changed').className).toBe('text-sm text-text');
    expect(en.queryByText('Check the key of this machine')).toBe(null);
    expect(en.queryByText('This app does not know its key yet.')).toBe(null);
    expect(en.getByText(/^The key of this machine CHANGED/).textContent).toBe(
      'The key of this machine CHANGED since the last time. It may have been reinstalled, or someone may be in the middle. Nothing is accepted from here: confirm what happened and, if the new key really is its own, take the old one out of where it is kept: the known_hosts of the app (in the private folder of Verbo) or your ~/.ssh/known_hosts. Then test again.',
    );
    document.documentElement.lang = 'pt';
    const pt = within(
      render(<OutcomeComponent busy={false} link={linkOf().link} probe={probe} />).container,
    );
    expect(pt.getByText('A chave desta máquina mudou').tagName).toBe('P');
    expect(pt.getByText(/^A chave desta máquina MUDOU/).textContent).toBe(
      'A chave desta máquina MUDOU desde a última vez. Ela pode ter sido reinstalada, ou alguém pode estar no meio do caminho. Nada é aceito por aqui: confirme o que houve e, se a chave nova é mesmo a dela, tire a antiga de onde ela está guardada: o known_hosts do app (na pasta privada do Verbo) ou o seu ~/.ssh/known_hosts. Depois teste de novo.',
    );
    expect(pt.queryByText('Confiar nesta máquina')).toBe(null);
    document.documentElement.lang = 'en';
  });

  test('[OUTCOM-BUS-U11] a trust that failed speaks by the code of the error, in the language of the interface, with what the main process said discreet below; an unknown code shows what it said', () => {
    const probe = probeOf('untrusted', {
      keys: [{ type: 'ssh-ed25519', fingerprint: FINGERPRINT }],
    });
    const failed = linkOf({
      trustFailure: 'unreachable',
      error: 'ssh-keyscan: tempo esgotado',
    }).link;
    document.documentElement.lang = 'pt';
    const pt = within(
      render(<OutcomeComponent busy={false} link={failed} probe={probe} />).container,
    );
    expect(
      pt.getByText(
        'A máquina não respondeu quando a chave foi lida de novo. Confira a rede e tente de novo.',
      ).className,
    ).toBe('text-xs text-danger');
    expect(pt.getByText('ssh-keyscan: tempo esgotado').className).toBe(
      'text-xs text-faint font-mono',
    );
    document.documentElement.lang = 'en';
    const en = within(
      render(<OutcomeComponent busy={false} link={failed} probe={probe} />).container,
    );
    expect(
      en.getByText(
        'The machine did not answer when its key was read again. Check the network and try again.',
      ).className,
    ).toBe('text-xs text-danger');
    const changed = linkOf({ trustFailure: 'host-key-changed', error: 'outra chave' }).link;
    expect(
      within(
        render(<OutcomeComponent busy={false} link={changed} probe={probe} />).container,
      ).getByText(
        'The key of the machine changed between the test and now, so nothing was saved. Test again.',
      ).className,
    ).toBe('text-xs text-danger');
    const unread = linkOf({ trustFailure: 'unreadable-keys', error: 'sem chave' }).link;
    expect(
      within(
        render(<OutcomeComponent busy={false} link={unread} probe={probe} />).container,
      ).getByText(
        'The key of the machine could not be read from here. Connect once from the terminal and test again.',
      ).className,
    ).toBe('text-xs text-danger');
    const unsaved = linkOf({ trustFailure: 'trust-failed', error: 'disco cheio' }).link;
    expect(
      within(
        render(<OutcomeComponent busy={false} link={unsaved} probe={probe} />).container,
      ).getByText('The key could not be saved on this device.').className,
    ).toBe('text-xs text-danger');
    const odd = linkOf({ trustFailure: 'something-new', error: 'Algo que ninguém previu.' }).link;
    expect(
      within(
        render(<OutcomeComponent busy={false} link={odd} probe={probe} />).container,
      ).getByText('Algo que ninguém previu.').className,
    ).toBe('text-xs text-danger');
  });

  test('[OUTCOM-BUS-U12] a stopped server shows the command that starts it and, discreet, that with the Verbo app installed there opening it is enough', () => {
    document.documentElement.lang = 'pt';
    const pt = render(
      <OutcomeComponent busy={false} link={linkOf().link} probe={probeOf('stopped')} />,
    );
    expect(commandsOf(pt.container)).toStrictEqual(['systemctl --user start verbo-ade']);
    expect(
      within(pt.container).getByText(
        'Se a máquina tem o app do Verbo instalado, basta abrir o app nela.',
      ).className,
    ).toBe('text-xs text-faint');
    document.documentElement.lang = 'en';
    const en = render(
      <OutcomeComponent busy={false} link={linkOf().link} probe={probeOf('stopped')} />,
    );
    expect(
      within(en.container).getByText(
        'If the machine has the Verbo app installed, opening the app there is enough.',
      ).className,
    ).toBe('text-xs text-faint');
  });

  test('[OUTCOM-BUS-U13] checking the key of a machine already linked, the address is not to change: trusting is the step, and with the key already known the step is reconnecting', () => {
    document.documentElement.lang = 'en';
    const checking = { id: 'fazenda', name: 'Fazenda' };
    const asked = linkOf({ checking });
    const untrusted = render(
      <OutcomeComponent
        busy={false}
        link={asked.link}
        probe={probeOf('untrusted', { keys: [{ type: 'ssh-ed25519', fingerprint: FINGERPRINT }] })}
      />,
    );
    expect(buttonsOf(untrusted.container)).toStrictEqual([
      'Copy the command',
      'Test again',
      'Trust this machine',
    ]);
    fireEvent.click(within(untrusted.container).getByText('Trust this machine'));
    const known = render(
      <OutcomeComponent busy={false} link={asked.link} probe={probeOf('ready', { server })} />,
    );
    expect(buttonsOf(known.container)).toStrictEqual(['Reconnect']);
    fireEvent.click(within(known.container).getByText('Reconnect'));
    expect(asked.done).toStrictEqual(['trust', 'reconnect']);
    const changed = render(
      <OutcomeComponent
        busy={false}
        link={asked.link}
        probe={probeOf('untrusted', {
          keys: [{ type: 'ssh-ed25519', fingerprint: FINGERPRINT }],
          changed: true,
        })}
      />,
    );
    expect(buttonsOf(changed.container)).toStrictEqual(['Test again']);
  });

  test('[OUTCOM-BUS-U14] the key reads in the order the person checks it: what the machine shows, the whole fingerprint in a block that wraps and can be selected, and only then the command that shows the one on the machine', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(
      <OutcomeComponent
        busy={false}
        link={linkOf().link}
        probe={probeOf('untrusted', { keys: [{ type: 'ssh-ed25519', fingerprint: FINGERPRINT }] })}
      />,
    );
    const view = within(container);
    const shown = view.getByText('A máquina apresenta a chave com esta impressão digital:');
    const compare = view.getByText(
      'Antes de confiar, rode este comando na própria máquina e veja se a impressão digital é a mesma:',
    );
    expect(shown.className).toBe('text-xs text-muted');
    expect(
      Array.from(container.querySelectorAll('pre'), (block) => block.textContent),
    ).toStrictEqual([FINGERPRINT, 'ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub']);
    expect(
      Array.from(shown.parentElement?.children ?? [], (part) => part.textContent).slice(0, 3),
    ).toStrictEqual([shown.textContent, `ssh-ed25519${FINGERPRINT}`, compare.textContent]);
    document.documentElement.lang = 'en';
  });

  test('[OUTCOM-BUS-U15] the buttons can go down a line in a narrow window, the two of the right together, so none leaves the window', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <OutcomeComponent
        busy={false}
        link={linkOf().link}
        probe={probeOf('untrusted', { keys: [{ type: 'ssh-ed25519', fingerprint: FINGERPRINT }] })}
      />,
    );
    const view = within(container);
    const together = view.getByText('Trust this machine').parentElement;
    expect(together?.className).toBe('flex flex-row gap-2 items-center');
    expect(together?.textContent).toBe('Test againTrust this machine');
    expect(together?.parentElement?.className).toBe('flex flex-row gap-2 items-center flex-wrap');
    expect(view.getByText('Change the address').parentElement).toBe(together?.parentElement);
  });
});
