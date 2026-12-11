// Os arquivos da carga sintética da medição de desempenho (docs/desempenho.md), chamado pelo
// carga.sh, que confere as pastas, apaga a carga de antes e cria os repositórios dos projetos.
// Determinístico: nada de aleatório nem de relógio; as datas saem de um instante fixo.
//
// Uso: node carga.mjs <VERBO_CONFIG_DIR> <VERBO_USER_DATA> <pasta dos projetos>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [config, userData, projectsDir] = process.argv.slice(2);
if (!config || !userData || !projectsDir) {
  process.stderr.write('uso: node carga.mjs <config> <user-data> <projetos>\n');
  process.exit(2);
}

/** Quantos projetos, quantos chats por projeto e quantos na pasta pessoal (o longo é um deles). */
const PROJECTS = 5;
const PER_PROJECT = 6;
const PERSONAL = 10;
/** Os turnos do chat longo: 10 eventos cada, 2.000 no total. */
const LONG_TURNS = 200;
/** Os turnos de um chat curto. */
const SHORT_TURNS = 2;

/** O instante fixo de onde saem todas as datas: 1º de novembro de 2026, 09:00 UTC. */
const EPOCH = Date.UTC(2026, 10, 1, 9, 0, 0);
const at = (seconds) => new Date(EPOCH + seconds * 1000).toISOString();

const projectPath = (n) => join(projectsDir, `projeto-${n}`);

const runtime = [
  'runtime:',
  '  provider: claude-code',
  '  model: claude-sonnet-5-5',
  '  effort: medium',
  '  permissionMode: default',
];

function chatMd(chat) {
  const lines = [
    '---',
    'version: 1',
    `title: ${chat.title}`,
    ...runtime,
    `createdAt: ${at(chat.start)}`,
    `lastAt: ${at(chat.start + chat.turns * 60)}`,
    ...(chat.project ? [`project: ${chat.project}`] : []),
    '---',
    '',
  ];
  return lines.join('\n');
}

function answer(turn) {
  return [
    `## Passo ${turn + 1}`,
    '',
    `O módulo **${turn % 7 === 0 ? 'chats' : 'projetos'}** foi conferido. Pontos:`,
    '',
    '- a lista de itens continua ordenada;',
    '- o estado vem do store de recursos;',
    `- a operação ${turn} respondeu sem erro.`,
    '',
    '```ts',
    `export function passo${turn}(itens: readonly string[]): string[] {`,
    `  return itens.filter((item) => item.length > ${turn % 5}).map((item) => item.trim());`,
    '}',
    '```',
    '',
    `| Arquivo | Linhas |`,
    `| --- | --- |`,
    `| src/passo-${turn}.ts | ${10 + (turn % 40)} |`,
  ].join('\n');
}

/** Um turno: a mensagem, o raciocínio, três ferramentas com o resultado, a resposta e o fim. */
function turnEvents(turn, start) {
  const t = (offset) => at(start + turn * 60 + offset);
  const tools = [0, 1, 2].flatMap((n) => {
    const call = `call-${turn}-${n}`;
    return [
      { type: 'tool', at: t(2 + n * 2), call, name: 'command', input: `ls src/passo-${turn}-${n}` },
      {
        type: 'result',
        at: t(3 + n * 2),
        call,
        ok: n !== 2 || turn % 9 !== 0,
        summary: `src/passo-${turn}-${n}.ts`,
      },
    ];
  });
  return [
    { type: 'user', at: t(0), text: `Confira o passo ${turn + 1} e explique.`, images: [] },
    { type: 'reasoning', at: t(1), text: `Vou ler os arquivos do passo ${turn + 1} antes.` },
    ...tools,
    { type: 'text', at: t(9), text: answer(turn) },
    { type: 'end', at: t(10), ok: true },
  ];
}

function writeChat(chat) {
  const dir = join(config, 'chats', chat.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'chat.md'), chatMd(chat));
  const events = Array.from({ length: chat.turns }, (_, turn) => turnEvents(turn, chat.start));
  writeFileSync(
    join(dir, 'messages.jsonl'),
    events
      .flat()
      .map((event) => JSON.stringify(event))
      .join('\n') + '\n',
  );
}

const pad = (n) => String(n).padStart(2, '0');

/** Os chats: os da pasta pessoal (o primeiro é o longo) e os de cada projeto, um minuto a mais cada. */
const personal = Array.from({ length: PERSONAL }, (_, n) => ({
  title: n === 0 ? 'Chat longo (2.000 eventos)' : `Chat pessoal ${pad(n)}`,
  turns: n === 0 ? LONG_TURNS : SHORT_TURNS,
  project: undefined,
}));
const inProjects = Array.from({ length: PROJECTS * PER_PROJECT }, (_, n) => ({
  title: `Chat do projeto ${Math.floor(n / PER_PROJECT) + 1} (${pad((n % PER_PROJECT) + 1)})`,
  turns: SHORT_TURNS,
  project: projectPath(Math.floor(n / PER_PROJECT) + 1),
}));
const chats = [...personal, ...inProjects].map((chat, n) => ({
  ...chat,
  id: `2026-11-01-carga${pad(n + 1)}`,
  start: n * 3600,
}));

chats.forEach(writeChat);

const projects = Array.from({ length: PROJECTS }, (_, n) => projectPath(n + 1));
projects.forEach((path, n) => {
  mkdirSync(join(path, '.verbo'), { recursive: true });
  writeFileSync(
    join(path, '.verbo', 'verbo.yaml'),
    `version: 1\nname: Projeto ${n + 1}\nbase: main\n`,
  );
  writeFileSync(join(path, 'README.md'), `# Projeto ${n + 1}\n\nUm projeto da carga sintética.\n`);
});

const privateDir = join(userData, 'private');
mkdirSync(privateDir, { recursive: true, mode: 0o700 });
writeFileSync(
  join(privateDir, 'projects.yaml'),
  ['version: 1', 'projects:', ...projects.map((path) => `  - ${path}`), ''].join('\n'),
);

process.stdout.write(
  `carga: ${chats.length} chats (1 longo, ${LONG_TURNS * 10} eventos), ${projects.length} projetos\n`,
);
