import { systemContract } from '../contracts/system.contract';
import type { BridgeOf } from '../kernel/bridge';

/** Todos os contratos expostos ao renderer, por módulo. */
export const imagoContracts = {
  system: systemContract,
};

export type ImagoBridge = BridgeOf<typeof imagoContracts>;
