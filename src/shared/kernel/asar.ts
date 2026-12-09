/**
 * Um arquivo do app que roda fora dele (um binário, um launcher): no app instalado, o que está no
 * asar mora ao lado, desempacotado (`asarUnpack` no electron-builder). O sistema não executa nada de
 * dentro do asar (`spawn` falha com `ENOTDIR`). Fora do asar (em desenvolvimento), o caminho fica.
 */
export function unpacked(path: string): string {
  return path.replace(/([\\/])app\.asar([\\/])/, '$1app.asar.unpacked$2');
}
