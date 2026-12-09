/**
 * A opção que o `AppRun` do AppImage põe à frente dos argumentos quando o sistema não deixa criar
 * user namespaces (o padrão do Ubuntu 24.04 em diante). Em modo Node o binário a recusa
 * (`bad option`): o servidor a recebe como argumento e a ignora.
 */
export const SANDBOX_FLAG = '--no-sandbox';

/**
 * O script do servidor mora na montagem temporária do AppImage, cujo caminho muda a cada vez que ele
 * roda: o código acha o script a partir do binário montado.
 */
const BOOT = [
  "const p=require('node:path');",
  "import(require('node:url').pathToFileURL(p.join(p.dirname(process.execPath),'resources','app.asar','out','main','server.js')).href)",
].join('');

/**
 * Os argumentos que rodam um comando do servidor (`serve`, por exemplo) pelo AppImage, em modo Node
 * (`ELECTRON_RUN_AS_NODE`). O AppImage é o caminho que não muda (o serviço do sistema e as
 * atualizações apontam para ele). O `--no-sandbox` vai na linha, depois do `--` (o fim das opções do
 * Node): achando-o lá, o `AppRun` não põe outro na frente, e o Node o entrega ao script.
 */
export function appImageArgs(command: string): string[] {
  return ['-e', BOOT, '--', SANDBOX_FLAG, command];
}
