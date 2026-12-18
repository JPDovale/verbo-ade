# Verbo ADE: regras para os agentes

As regras do repositório estão nos `docs/` (a arquitetura e os gates em `docs/qualidade.md`; o resto por área) e em `.quality/quality.json`. Leia o doc da área antes de mexer nela.

## Issues: curtas, uma tarefa e não uma spec

Toda issue aberta ou editada (pela `create_issue`, pela `update_issue` ou à mão) segue `docs/tarefas.md`. Leia esse doc antes de escrever uma. O essencial:

- A issue é um item da lista de tarefas: diz **o que** fazer, não **como**. Quem planeja é a linha de agentes (a triagem e o especificador leem o código e escrevem a spec).
- Em inglês. Título `Area — What to do`; seções `Where`, `Problem` (bug) ou `What changes`, `Done when` e, se houver, `Origin`.
- Cada seção em uma ou duas frases, ou em poucos itens curtos; a issue inteira se lê em meio minuto.
- `Where` é a tela ou a parte do app, nas palavras de quem usa. `Done when` é o que se confere de fora.
- Nada de arquivos, linhas, funções, classes, trechos de código, ideia de correção, estrutura ou testes. Só em casos raros, quando o lugar não se diz de outro jeito (um script, um arquivo de configuração, um caso de spec), cite o arquivo ou o caso, sem linha.
- Uma decisão que a pessoa já tomou entra numa frase ("Decided: …"); o resto fica para a spec.
- Antes de abrir, procure se uma issue já cobre o assunto. Uma issue por problema.
