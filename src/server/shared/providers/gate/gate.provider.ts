import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** O que o portão põe no disco. */
export interface GateFiles {
  /** A pasta com o `pnpm` e o `npx` do portão: na frente do PATH, eles atendem antes dos de verdade. */
  readonly bin: string;
  /** Um script que põe `bin` na frente do PATH, para um shell que lê os arquivos da pessoa antes. */
  readonly env: string;
  /**
   * Um `ZDOTDIR` cujos arquivos do zsh leem os da pessoa e, no fim, põem `bin` na frente do PATH: o
   * shell de um agente que refaz o PATH pelo `.zshrc` (o do Codex) também passa pelo portão.
   */
  readonly zdotdir: string;
}

/**
 * A vez dos comandos pesados na máquina (testes, tipos, lint, build): poucas vagas, as mesmas para as
 * baterias da fila e para o que cada agente roda no próprio sandbox, e uma vaga a mais só abre com
 * memória livre. Sem isso, sessões que chegam juntas à verificação somam vários GB cada, e a máquina
 * troca com o disco até o kernel matar processos.
 */
export abstract class GateProvider {
  /** Escreve o portão (de novo a cada subida: o que está no disco é o desta versão). */
  abstract install(): Result<GateFiles, AppError>;
}
