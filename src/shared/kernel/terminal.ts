/** O caractere que abre as cores e os movimentos do terminal (ESC). */
const ESCAPE = String.fromCharCode(27);

/** As sequências do terminal (cores, limpar a linha, o título da janela). */
const CONTROLS = new RegExp(`${ESCAPE}\\[[0-9;?]*[ -/]*[@-~]|${ESCAPE}\\][^\\u0007]*\\u0007`, 'g');

/** A saída como texto limpo, para quem não a desenha num terminal (os agentes, os arquivos). */
export function plain(text: string): string {
  return text.replace(CONTROLS, '').replace(/\r\n?/g, '\n');
}

/**
 * A saída de um comando vai para uma tela de terminal, mas ele roda sem um: as ferramentas só a
 * colorem se alguém pedir (as variáveis da receita valem por cima).
 */
export const COLORS = { FORCE_COLOR: '1', CLICOLOR_FORCE: '1', COMPOSE_ANSI: 'always' };
