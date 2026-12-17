import { background } from '../../../../shared/kernel/background';
import type { AppError } from '../../../../shared/kernel/error';
import { thrown } from '../../../../shared/kernel/log';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Upgrade } from '../../../../shared/schemas/host.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { LifecycleProvider } from '../../../shared/providers/lifecycle/lifecycle.provider';
import type { UpgradeRepository } from '../repositories/upgrade.repository';
import type { StageService } from './stage.service';

/** A pasta dos downloads das versões, na pasta privada. */
const DOWNLOADS = 'upgrades';

/**
 * Começa a sincronização do servidor sem interface com a versão pedida pela interface conectada: a
 * preparação (baixar, conferir e instalar ao lado) segue em segundo plano, e o pedido volta na hora
 * com o estado. Recusa no servidor que não é o do pacote instalado (`not-headless`), na versão que já
 * roda (`already-current`) e com outra versão ainda a caminho, baixando, conferindo ou instalando
 * (`upgrade-busy`). Com a mesma versão andando, devolve como ela está; com outra já pronta, também a
 * devolve (com a versão dela): falta só o reinício, e quem pediu decide. Instalar a pedida por cima
 * não serve: o `install.sh` apagaria a versão que roda, já que o `current` aponta para a pronta.
 */
export class UpgradeService {
  constructor(
    private readonly upgrades: UpgradeRepository,
    private readonly stage: StageService,
    private readonly lifecycle: LifecycleProvider,
    private readonly documents: DocumentsProvider,
  ) {}

  execute(version: string): Result<Upgrade, AppError> {
    const running = this.lifecycle.identity();
    if (!running.ok) return running;
    const { root, releases } = running.value;
    if (root === null)
      return fail({
        code: 'not-headless',
        message:
          'Este servidor não é o do pacote sem interface instalado: ele não se atualiza pela interface.',
      });
    if (version === running.value.version)
      return fail({ code: 'already-current', message: `O servidor já está na versão ${version}.` });
    const now = this.upgrades.state();
    if (now !== null && this.upgrades.ongoing())
      return now.version === version || now.phase === 'ready'
        ? ok(now)
        : fail({
            code: 'upgrade-busy',
            message: `O servidor já está se sincronizando com a versão ${now.version}.`,
          });
    const downloads = this.documents.prepare(DOWNLOADS);
    if (!downloads.ok) return downloads;
    const begun = this.upgrades.start(version);
    background(
      () => this.stage.execute({ version, root, releases, downloads: downloads.value }),
      (error) => this.upgrades.fail({ code: 'install-failed', message: thrown(error) }),
    );
    return ok(begun);
  }
}
