import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { OpenerProvider } from '../../../shared/providers/opener/opener.provider';

/** Os esquemas que podem sair do app para o sistema: só páginas da web. */
const ALLOWED: ReadonlySet<string> = new Set(['http:', 'https:']);

/**
 * Um link que a janela quer abrir fora do app. O endereço vem do que a tela mostra, e parte disso
 * vem de um servidor (o desta máquina ou o de uma remota): só uma página da web (`http`, `https`) é
 * entregue ao sistema. Qualquer outro esquema (`file:`, `smb:`, o de um aplicativo) é negado sem
 * abrir nada, e um texto que nem é endereço também. `true`: foi entregue; `false`: foi negado.
 */
export class ExternalService {
  constructor(private readonly opener: OpenerProvider) {}

  execute(url: string): Promise<Result<boolean, AppError>> {
    const address = URL.canParse(url) ? new URL(url) : undefined;
    if (!address || !ALLOWED.has(address.protocol)) return Promise.resolve(ok(false));
    // Vai ao sistema o endereço como foi lido aqui, não o texto que chegou: o que foi conferido e
    // o que é aberto nunca são coisas diferentes.
    return this.opener.open(address.href);
  }
}
