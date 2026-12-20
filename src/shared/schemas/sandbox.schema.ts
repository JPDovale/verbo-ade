import { z } from 'zod';
import { fingerprint } from '../kernel/fingerprint';
import { storedFile } from '../kernel/stored';
import { waitsForSchema } from './machine.schema';
import { branchSchema, projectPathSchema } from './project.schema';

/** O nome de uma variável de ambiente: letras, dígitos e `_`, sem começar por dígito. */
const envNameSchema = z
  .string()
  .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'Use um nome de variável: letras, dígitos e _.');

/** Uma porta TCP fora das reservadas ao sistema. */
const portSchema = z.number().int().min(1024).max(65535);

/** Um caminho dentro do repositório (relativo à raiz, sem sair dela). */
const insideSchema = z
  .string()
  .regex(/^(?![\\/])(?!.*(?:^|[\\/])\.\.(?:[\\/]|$)).+$/, 'Use um caminho relativo à raiz, sem ..');

/**
 * Uma porta da aplicação: a variável que a diz. Cada sandbox ganha a sua, só dele, reservada desde a
 * criação até ele ser apagado; a `open` é a que diz que a aplicação subiu (e vira o endereço).
 */
const recipePortSchema = z.strictObject({
  env: envNameSchema,
  /** O serviço que escuta nela (`API`, `Front do aluno`), como os agentes e a interface o mostram. */
  name: z.string().trim().min(1).optional(),
  open: z.boolean().optional(),
  /**
   * A porta que o projeto usa fora do sandbox (`localhost:3333` nos `.env`): nos arquivos copiados e
   * nos composes, ela vira a porta do sandbox.
   */
  default: portSchema.optional(),
  /**
   * O comando que sobe só o que atende nesta porta (um front, a API), na raiz da cópia: com ele, a
   * porta ganha a caixa de subir na próxima vez, e só as marcadas sobem (junto com o `run`, se há).
   */
  run: z.string().min(1).optional(),
  /**
   * Como saber que o serviço desta porta está de pé: um caminho (`/health`) é um GET nele, saudável
   * com 2xx ou 3xx; `tcp` basta a porta aceitar conexão. Com ele, a aplicação só fica no ar (e o
   * `sandbox_start` só devolve) quando todas as portas com saúde que sobem respondem. A porta que diz
   * que a aplicação subiu (a `open`) é sempre conferida: sem `health`, basta aceitar conexão.
   */
  health: z
    .string()
    .regex(/^(?:tcp|\/\S*)$/, 'Use tcp, ou um caminho HTTP que começa com / (/health).')
    .optional(),
});

/**
 * Uma bateria de testes do projeto: o id (que os agentes pedem), o nome, o comando, o comando sobre
 * caminhos e o limite.
 */
export const suiteSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use kebab-case no id da bateria.'),
  name: z.string().min(1).optional(),
  /** O comando da execução completa (o repositório inteiro). */
  run: z.string().min(1),
  /**
   * O comando que roda a bateria só sobre os caminhos pedidos, que chegam a ele em `VERBO_PATHS`, um
   * por linha. Sem ele, a bateria não aceita caminhos.
   */
  paths: z.string().min(1).optional(),
  /** Em segundos; passou disso, a bateria é parada e conta como falha. */
  timeout: z.number().int().min(1).max(86_400).default(1800),
});

/**
 * Os testes do projeto: quantas execuções rodam ao mesmo tempo nesta máquina (cada uma numa cópia
 * só dela, com portas e containers só dela) e as baterias.
 */
const testsSchema = z.strictObject({
  parallel: z.number().int().min(1).max(10).default(1),
  /**
   * Um arquivo de variáveis só dos testes (`NOME=valor`, como um `.env`), na pasta do projeto: elas
   * entram no ambiente das baterias por cima de todas as outras, com as portas da vaga no lugar
   * (`${COMPOSE_POSTGRES_5432}`, `localhost:5432`).
   */
  envFile: insideSchema.optional(),
  suites: z
    .array(suiteSchema)
    .min(1)
    .refine(
      (suites) => new Set(suites.map((suite) => suite.id)).size === suites.length,
      'Cada bateria com um id diferente.',
    ),
});

/**
 * O `.verbo/sandbox.yaml` de um projeto, versionado com ele: como a aplicação sobe num sandbox.
 * - `setup`: os comandos que preparam a cópia (instalar as dependências), na ordem, antes da primeira
 *   subida;
 * - `seed`: os comandos que deixam os dados do sandbox prontos (subir o banco, restaurar um dump,
 *   migrar, popular), na ordem, depois do `setup`, também só na primeira subida; a fila de testes
 *   não os roda (as vagas começam com o banco vazio e o derrubam no fim);
 * - `run`: o comando que sobe a aplicação (uma linha do shell, na raiz da cópia); quem sobe cada
 *   parte por si põe o comando de cada uma na porta dela (`ports[].run`), e aí o `run` é opcional;
 * - `ports`: as variáveis de porta; cada sandbox recebe portas só dele;
 * - `env`: variáveis a mais, onde `${PORTA}` vira a porta do sandbox (`DATABASE_URL`, `VITE_API_URL`…);
 * - `copy`: arquivos fora do git (um `.env`) copiados da pasta do projeto para a cópia, também com as
 *   portas do sandbox no lugar das variáveis.
 * - `compose`: os arquivos do docker compose que o sandbox isola: cada porta publicada ganha uma
 *   porta do sandbox, os nomes fixos de container saem e o projeto do compose é só dele; todo
 *   `docker compose` rodado no sandbox (pelos scripts do projeto ou por um agente) usa essa cópia.
 * - `tests`: as baterias de testes e quantas execuções rodam em paralelo; cada execução roda numa
 *   cópia do código de quem pediu, com o mesmo isolamento (portas, `copy`, `compose`) dos sandboxes.
 * Em `env` e em `copy`, `${SANDBOX_ID}` e `${SANDBOX_NAME}` dizem qual é o sandbox; e as portas de
 * sempre (`default`, as publicadas nos composes) viram as do sandbox (`localhost:5432`, `PORT=3333`).
 */
const recipeSchema = z
  .strictObject({
    version: z.literal(1),
    setup: z.array(z.string().min(1)).default([]),
    seed: z.array(z.string().min(1)).default([]),
    run: z.string().min(1).optional(),
    ports: z
      .array(recipePortSchema)
      .min(1)
      .max(20)
      .refine(
        (ports) => new Set(ports.map((port) => port.env)).size === ports.length,
        'Cada porta numa variável diferente.',
      )
      .refine(
        (ports) => ports.filter((port) => port.open === true).length <= 1,
        'Só uma porta é a open.',
      ),
    env: z.record(envNameSchema, z.string()).default({}),
    copy: z.array(insideSchema).default([]),
    compose: z.array(insideSchema).default([]),
    tests: testsSchema.optional(),
  })
  .refine(
    (recipe) => recipe.run !== undefined || recipe.ports.some((port) => port.run !== undefined),
    {
      message: 'Diga como a aplicação sobe: o run, ou o run de cada porta.',
      path: ['run'],
    },
  );

/**
 * Um sandbox, na pasta privada: uma worktree limpa do projeto, numa pasta só dele, com as portas que
 * ele reservou. `branch` é a branch criada para ele (`null`: o HEAD solto em `from`).
 */
const sandboxRecordSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  project: projectPathSchema,
  name: z.string().min(1),
  path: projectPathSchema,
  from: branchSchema,
  branch: branchSchema.nullable(),
  ports: z.record(envNameSchema, portSchema),
  /** A variável da porta que diz que a aplicação subiu (`null` antes da primeira subida). */
  open: envNameSchema.nullable(),
  /** O `setup` da receita já rodou nesta cópia. */
  prepared: z.boolean(),
  created: z.string().min(1),
  /**
   * Um sandbox de verdade; a cópia de trabalho de uma tarefa delegada a um agente (que aparece na
   * lista como os sandboxes); ou a cópia de uma vaga da fila de testes (que não aparece na lista dos
   * sandboxes, mas reserva portas como eles). Sem ele, um sandbox.
   */
  kind: z.enum(['sandbox', 'task', 'slot']).optional(),
  /**
   * A pasta do `docker` do sandbox (os composes reescritos e o shim), quando ela não fica ao lado da
   * cópia: um sandbox na pasta de quem chamou (a raiz do projeto, a worktree de um agente) a guarda
   * na pasta dos sandboxes. Sem ela, `<path>.docker`.
   */
  sidecar: projectPathSchema.optional(),
  /** Numa vaga de testes: o que já preparou a cópia (o setup e a árvore do código); muda, roda de novo. */
  fingerprint: z.string().optional(),
  /**
   * O chat que criou a pasta ou subiu a aplicação nela por um caminho dado (uma worktree que o
   * agente criou fora da cópia do chat): é por ele que a seção lateral do chat a mostra.
   */
  chat: z.string().min(1).optional(),
  /**
   * Os serviços dos composes que sobem neste sandbox (com os de que eles dependem), escolhidos por
   * quem o subiu: os outros ficam desligados. Sem ele, todos.
   */
  services: z.array(z.string().min(1)).optional(),
  /**
   * As portas com comando próprio (`ports[].run` da receita) que sobem neste sandbox, pela variável:
   * as outras ficam de fora. Sem ele, todas.
   */
  apps: z.array(envNameSchema).optional(),
});

/** Quantos sandboxes de um projeto podem estar no ar ao mesmo tempo nesta máquina. */
export const sandboxLimitSchema = z.number().int().min(1).max(20);

/**
 * O `sandboxes.yaml` da pasta privada: os sandboxes desta máquina e, por projeto (a raiz), quantos
 * podem estar no ar ao mesmo tempo (sem limite, quantos pedirem); os que passam esperam na fila.
 */
export const sandboxesFileSchema = z.strictObject({
  version: z.literal(1),
  sandboxes: z.array(sandboxRecordSchema),
  limits: z.record(projectPathSchema, sandboxLimitSchema).optional(),
});

/**
 * Em que pé um sandbox está: parado, na fila (o projeto já tem o limite de sandboxes no ar),
 * preparando a cópia, subindo, no ar, parando ou caído.
 */
const sandboxStatusSchema = z.enum([
  'stopped',
  'queued',
  'preparing',
  'starting',
  'running',
  'stopping',
  'failed',
]);

/**
 * Um sandbox como a interface o vê: o registro (e se é a cópia de uma tarefa), o estado agora, o
 * endereço e o erro, se caiu.
 */
export const sandboxSchema = z.strictObject({
  id: sandboxRecordSchema.shape.id,
  /** Um sandbox numa pasta, o de uma cópia de tarefa, ou uma cópia em que nada foi iniciado. */
  kind: z.enum(['sandbox', 'task', 'worktree']),
  project: projectPathSchema,
  name: z.string().min(1),
  path: projectPathSchema,
  from: branchSchema,
  branch: branchSchema.nullable(),
  ports: z.record(envNameSchema, portSchema),
  status: sandboxStatusSchema,
  url: z.string().nullable(),
  error: z.string().nullable(),
  /** O chat que criou a pasta, ou que subiu a aplicação nela por um caminho dado. */
  chat: z.string().min(1).optional(),
  /**
   * Subindo ou no ar: se cada porta conferida (as com `health` na receita, ou a `open`) responde agora,
   * pela variável. Sem nada para conferir, ausente.
   */
  health: z.record(envNameSchema, z.boolean()).optional(),
  /** Na fila, com um limite da máquina: por que espera agora (o projeto ou só a máquina no limite). */
  waitsFor: waitsForSchema.optional(),
});

/**
 * O quanto um sandbox gasta agora: a aplicação (o grupo de processos dela) e os containers dos
 * composes dele. `cpu` em porcentagem da máquina inteira (100 = todos os núcleos); `memory` em
 * bytes, de `total` (a memória da máquina). Medido na hora: nada disso é gravado.
 */
export const sandboxUsageSchema = z.strictObject({
  id: sandboxRecordSchema.shape.id,
  cpu: z.number().min(0).max(100),
  memory: z.number().int().min(0),
  total: z.number().int().min(0),
});

/**
 * Um serviço dos composes de um sandbox: se ele está marcado para subir na próxima subida, se sobe
 * mesmo sem marcar (um marcado depende dele) e se tem um container no ar agora.
 */
export const sandboxContainerSchema = z.strictObject({
  name: z.string().min(1),
  chosen: z.boolean(),
  needed: z.boolean(),
  running: z.boolean(),
});

/** Uma porta da receita com comando próprio: a variável, o nome e se sobe na próxima subida. */
export const sandboxAppSchema = z.strictObject({
  env: envNameSchema,
  name: z.string().min(1),
  chosen: z.boolean(),
});

export type Recipe = z.infer<typeof recipeSchema>;
export type SandboxApp = z.infer<typeof sandboxAppSchema>;
export type SandboxContainer = z.infer<typeof sandboxContainerSchema>;
export type SandboxUsage = z.infer<typeof sandboxUsageSchema>;
export type SandboxRecord = z.infer<typeof sandboxRecordSchema>;
export type SandboxStatus = z.infer<typeof sandboxStatusSchema>;
export type Sandbox = z.infer<typeof sandboxSchema>;

/** Em que pé uma execução de testes está. */
const testStatusSchema = z.enum(['queued', 'running', 'passed', 'failed', 'cancelled', 'error']);

/** O resultado de uma bateria numa execução. */
const suiteResultSchema = z.strictObject({
  suite: z.string().min(1),
  status: z.enum(['passed', 'failed', 'timeout', 'skipped']),
  code: z.number().int().nullable(),
  seconds: z.number().min(0),
  /** O fim do que a bateria escreveu (o que importa quando ela falha). */
  tail: z.string(),
  /**
   * Quando o resultado veio do cache, a execução onde a bateria passou: a mesma foto do código, a
   * mesma base e a mesma definição na receita (ela não rodou de novo).
   */
  reused: z.string().min(1).optional(),
});

/**
 * Uma execução de testes: de que projeto, a pasta de quem pediu (o projeto, um sandbox, a worktree
 * de um agente) e a foto do código dela no momento do pedido, as baterias, quem pediu, a vaga em que
 * roda e os resultados.
 */
export const testRunSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  project: projectPathSchema,
  source: projectPathSchema,
  /** A branch de quem pediu (`null` com o HEAD solto) e o commit da foto. */
  branch: branchSchema.nullable(),
  commit: z.string().min(1),
  /** A árvore da foto (o conteúdo, com o que não foi commitado): a chave do cache das baterias. */
  tree: z.string().min(1).optional(),
  /** Rodar todas as baterias, mesmo as que já passaram nesta foto (sem o cache). */
  fresh: z.boolean().optional(),
  /**
   * A branch base do código (a de onde a cópia de quem pediu saiu, senão a base do projeto), sem o
   * `origin/`: as baterias a recebem em `VERBO_BASE`. `null` sem base conhecida.
   */
  base: branchSchema.nullable().default(null),
  suites: z.array(z.string().min(1)),
  /**
   * Os caminhos (normalizados, relativos à raiz da cópia) sobre os quais as baterias rodam, só quando
   * o pedido os limita: elas os recebem em `VERBO_PATHS`, e rodam o comando `paths` da receita.
   */
  paths: z.array(z.string().min(1)).min(1).optional(),
  /** Num pedido com caminhos e sem baterias, as do projeto que ficaram de fora por não aceitá-los. */
  pathless: z.array(z.string().min(1)).min(1).optional(),
  /** Quem pediu: um chat (o id) ou a pessoa (`null`). */
  requester: z.string().nullable(),
  /** O agente do chat que pediu (o slug), quando é o chat de um. */
  agent: z.string().min(1).optional(),
  status: testStatusSchema,
  /** A vaga (1…parallel) em que roda ou rodou; `null` na fila. */
  slot: z.number().int().nullable(),
  /** Quantas execuções estão na frente dela na fila (0 fora da fila). */
  ahead: z.number().int().min(0),
  /**
   * Na fila, com um limite de testes da máquina: por que espera agora (a fila do projeto cheia, ou só
   * a máquina). Como `ahead`, calculado na leitura, nunca gravado.
   */
  waitsFor: waitsForSchema.optional(),
  created: z.string().min(1),
  started: z.string().nullable(),
  finished: z.string().nullable(),
  results: z.array(suiteResultSchema),
  /** Por que deu erro (a cópia não ficou pronta, o setup falhou…). */
  error: z.string().nullable(),
});

/**
 * O `tests/<id>/run.yaml` da pasta de configuração: uma execução gravada (a saída fica no
 * `output.log` ao lado), com o pedido de cancelar. A fila se recupera disso quando o servidor sobe.
 */
const testRunFileSchema = z.strictObject({
  version: z.literal(1),
  run: testRunSchema.omit({ ahead: true, waitsFor: true }),
  cancelled: z.boolean(),
});

/**
 * Uma bateria que passou, no cache da fila: a chave (a árvore da foto, a base e a definição da
 * bateria na receita), a execução onde passou, quanto levou e o fim da saída.
 */
const testCacheEntrySchema = z.strictObject({
  key: z.string().min(1),
  run: z.string().min(1),
  suite: z.string().min(1),
  code: z.number().int().nullable(),
  seconds: z.number().min(0),
  tail: z.string(),
});

/** O `tests/cache.yaml` da pasta de configuração: as baterias que passaram, das mais antigas às mais novas. */
const testCacheFileSchema = z.strictObject({
  version: z.literal(1),
  entries: z.array(testCacheEntrySchema),
});

export type Suite = z.infer<typeof suiteSchema>;
export type SuiteResult = z.infer<typeof suiteResultSchema>;
export type TestRun = z.infer<typeof testRunSchema>;
export type TestCacheEntry = z.infer<typeof testCacheEntrySchema>;

/**
 * A chave de uma bateria numa execução, no cache dos testes: a árvore da foto (o código, com o que não
 * foi commitado), a base (`VERBO_BASE`), o id e o resumo do que a define na receita (o comando, o
 * limite, o setup, as variáveis e os arquivos que entram na cópia). Numa execução limitada a
 * caminhos, o comando é o `paths` da bateria, e a chave ganha o resumo dos caminhos: uma execução
 * completa nunca serve a uma limitada, nem o contrário (e o `paths` não muda a chave da completa).
 * Sem a árvore (uma execução antiga), sem a bateria na receita ou, com caminhos, sem o `paths` dela,
 * nenhuma.
 */
export function testCacheKey(
  run: Omit<TestRun, 'ahead'>,
  recipe: Recipe,
  id: string,
): string | undefined {
  const suite = recipe.tests?.suites.find((one) => one.id === id);
  if (run.tree === undefined || suite === undefined) return undefined;
  const command = run.paths === undefined ? suite.run : suite.paths;
  if (command === undefined) return undefined;
  const definition = JSON.stringify([
    command,
    suite.timeout,
    recipe.setup,
    recipe.env,
    recipe.copy,
    recipe.compose,
    recipe.tests?.envFile ?? null,
  ]);
  const key = [run.tree, run.base ?? '-', id, fingerprint(definition)];
  return (run.paths === undefined ? key : [...key, fingerprint(run.paths.join('\n'))]).join(' ');
}

/** Os arquivos salvos deste domínio, cada um com as migrações das versões de antes (nenhuma ainda). */
export const recipeStored = storedFile(recipeSchema, 1, {});
export const sandboxesFileStored = storedFile(sandboxesFileSchema, 1, {});
export const testRunFileStored = storedFile(testRunFileSchema, 1, {});
export const testCacheFileStored = storedFile(testCacheFileSchema, 1, {});
