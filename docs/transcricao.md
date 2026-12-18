# Transcrição de voz

A pessoa dita no chat em vez de digitar: clica no microfone da caixa de mensagem e fala. Enquanto ela fala, o texto que o servidor já ouviu aparece na caixa uns 2 s depois de ela começar e cresce, na ordem, a cada pedaço do áudio, no ponto do cursor, apagado (provisório; o resto da caixa mantém a cor), e a caixa fica só leitura. Ao parar, o texto final toma o lugar do provisório e a caixa destrava para ela revisar e enviar; cancelar devolve a caixa como estava. Tudo roda nesta máquina, sem mandar o áudio para lugar nenhum.

## O modelo

Dois modelos, os dois exportados para ONNX e quantizados em int8 pelo [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx). Rodam na CPU, pelo addon nativo `sherpa-onnx-node`, no servidor (Node puro), com metade dos núcleos da máquina, até 4.

- **Parakeet TDT 0.6B v3** da NVIDIA (25 línguas europeias, português entre elas), um transdutor: uns 640 MB, em `<pasta privada>/models/parakeet-tdt-0.6b-v3-int8/`. É o padrão.
- **Whisper large-v3-turbo** da OpenAI (multilíngue): uns 990 MB, em `<pasta privada>/models/whisper-large-v3-turbo-int8/`. A língua é fixa em português (`pt`): o ditado é em pt-BR com termos técnicos em inglês, e a detecção automática decide trecho a trecho, errando nas prévias curtas (2 s) e nos trechos cheios de termos em inglês, trocando a língua no meio do texto. Com `pt`, os termos em inglês saem como se falam; quem dita em outra língua usa o Parakeet.

- **Download:** os modelos não vêm com o app. Em Configurações → Transcrição, cada modelo tem um cartão com o tamanho e o estado, e o botão **Baixar** dele busca os arquivos de uma revisão fixa do repositório no Hugging Face. Cada um vai para um temporário ao lado do destino e só é renomeado inteiro e com o SHA-256 conferido. O andamento aparece no cartão. Os dois baixam ao mesmo tempo, cada um com o seu andamento e o seu erro; um mesmo modelo só baixa uma vez por vez. Um servidor que reinicia no meio do download recomeça só o arquivo que faltava.
- **Remover:** o botão de remover de um modelo baixado apaga a pasta dele inteira (com o que um download deixou pela metade); enquanto ele baixa, a remoção é recusada (`busy`).
- **A escolha:** o cartão de cada modelo marca o que está **em uso** ou oferece **Usar este**. A escolha fica em `<pasta privada>/transcription.yaml` (`{ version: 1, model }`), desta máquina como os modelos baixados, e sobrevive a reiniciar. Sem o arquivo, ou com um que não se lê (o id de uma versão mais nova, por exemplo), vale o Parakeet. Dá para escolher um modelo ainda não baixado, e remover o escolhido: a escolha fica, e o ditado volta a pedir o download.
- **A gravação no ar:** o modelo escolhido quando a gravação começa (`start`) vale para ela inteira: o carregamento, os trechos, a prévia e o texto final ao parar. Trocar a escolha no meio vale da próxima gravação em diante. Transcrever qualquer outra gravação (de novo, interrompida, ou depois de o servidor reiniciar) usa a escolha de agora. Com o modelo da gravação removido no meio, a transcrição falha com `model-missing`, e a gravação fica para transcrever de novo.
- **Memória:** o modelo começa a carregar quando uma gravação começa (com ele baixado), em segundo plano, e cada pedaço que chega da gravação no ar o mantém na memória. Um modelo só fica na memória: pedir o outro solta o anterior antes de carregar o novo. Ele sai 3 minutos depois do último uso (o último pedaço ou o fim da última transcrição), nunca no meio de uma (o Parakeet ocupa quase 1 GB; o Whisper, mais).
- **Uma decodificação por vez:** o servidor inteiro tem um só modelo na memória e ouve um trecho de cada vez, com o mesmo teto de núcleos: o trecho ouvido durante a gravação, a prévia do trecho em aberto, o resto ao parar e a transcrição de uma gravação antiga entram na mesma fila. A prévia ocupa, no máximo, um lugar na fila, e sempre depois dos trechos fechados: uma nova só sai quando a anterior voltou, e os pedaços que chegam nesse meio tempo não pedem outra. O custo dela é CPU: até uma decodificação do trecho em aberto (até 25 s de áudio) por pedaço, nunca mais do que o modelo dá conta. A gravação parada não deixa trabalho nenhum em segundo plano.
- **Áudio longo:** o modelo ouve trechos de até 25 s (o mesmo corte para os dois: cabe na janela de 30 s do Whisper). Cada corte cai no momento mais quieto entre 15 s e 25 s do começo do trecho, para não partir uma palavra no meio.

## A gravação

```
[interface] microfone (16 kHz, mono) ──a cada 2 s──▶ transcription:append ──▶ disco
                                                          └──▶ trecho em aberto ──passou de 25 s──▶ modelo (em segundo plano)
                                                                    └──a cada pedaço──▶ prévia (no máximo uma no modelo)
                                                          trechos fechados + prévia ──▶ transcription:heard ──▶ texto provisório na caixa
            parar ──▶ transcription:transcribe ──▶ só o último trecho ──▶ texto final na caixa da mensagem
            cancelar ──▶ transcription:cancel ──▶ gravação interrompida (o áudio fica no disco)
```

1. `transcription:start` cria a gravação. Uma que ainda estava gravando (o app fechou no meio) fica **interrompida**. Com o modelo baixado, ele começa a carregar em segundo plano; a gravação não espera por ele.
2. O microfone grava PCM de 16 bits, 16 kHz, mono. A cada 2 s, um pedaço vai ao servidor (`transcription:append`), que o grava no disco na hora, um arquivo por pedaço.
3. Enquanto grava, o servidor junta cada pedaço gravado ao fim do trecho em aberto, na memória. Quando o trecho passa de 25 s, ele fecha no momento mais quieto, no mesmo lugar em que o áudio inteiro seria cortado, e vai ao modelo em segundo plano; o seguinte espera esse voltar. O texto de cada trecho fica na memória. Sem trecho fechado esperando nem com o modelo, o trecho em aberto inteiro vai ao modelo como **prévia**, só para o texto provisório: o primeiro pedaço (2 s) já tem uma, e quando ela volta, se o trecho cresceu, sai outra com o áudio mais recente. O servidor avisa (`transcription:heard`) os textos dos trechos fechados, na ordem, mais a prévia do trecho em aberto. Ele nunca avisa com um trecho fechado esperando ou com o modelo (o texto pularia esse trecho), e quando um trecho fechado volta com áudio no trecho em aberto, o aviso espera a prévia do trecho em aberto, para o texto não encolher e crescer de novo (se ela falha, o aviso sai só com os textos fechados). Uma prévia que volta depois de um corte novo, ou com a gravação já parada ou cancelada, é descartada; uma que falha não muda nada do que se ouviu (o texto final não depende dela).
4. A caixa da mensagem do chat onde o ditado começou se parte no cursor quando a pessoa clica no microfone (uma seleção fica, e o texto entra depois dela; sem cursor conhecido, no fim). Cada aviso do servidor põe o texto ouvido ali, no lugar do anterior, com um espaço de cada lado só onde o vizinho não é espaço em branco: o ditado aparece uns 2 s depois de começar e cresce a cada pedaço. Só o texto ouvido fica apagado; o texto de antes e de depois do cursor mantém a cor de sempre (uma camada atrás da caixa pinta o texto, e a caixa, transparente por cima dela, guarda o cursor, a seleção nativa e a rolagem). Do clique até o texto final entrar, a caixa fica só leitura (digitar, colar e soltar não mudam nada) e o envio fica desligado. Um trecho que o modelo não conseguiu ouvir não muda o que a caixa mostra: o texto final, que ouve tudo de novo, o substitui. Uma mensagem enviada antes do clique cujo envio falha no meio do ditado volta à frente da caixa, numa linha só dela, e fica lá ao parar, ao cancelar e ao trocar de chat; sem ditado, ela também volta à frente do que houver na caixa.
5. Ao parar, o último pedaço vai e `transcription:transcribe` espera o trecho que o modelo está ouvindo e ouve só o resto (os trechos que esperavam e o último, de até 25 s): a espera não cresce com a duração do ditado. Ela espera, no máximo, uma prévia que já estava com o modelo, e não lê nenhuma: o texto é o mesmo de ouvir tudo de uma vez e toma o lugar do provisório, com o texto de antes e de depois do cursor intacto; a caixa destrava. Nada é enviado sozinho.

**Cancelar.** Gravando, o botão ao lado do de parar cancela o ditado: a caixa volta na hora como estava, destravada, e o áudio que faltava vai ao servidor antes de `transcription:cancel`, que esquece o que se ouviu e deixa a gravação **interrompida**, com o áudio todo no disco. Trocar o chat da aba no meio da gravação, ou fechar a aba ou a janela, faz o mesmo. A gravação pertence à caixa que a começou: uma aba escondida continua recebendo o texto dela, e outra caixa não recebe nada. Fechada no meio da transcrição, nada se cancela: o servidor termina, e o texto fica na gravação.

O que se ouviu durante a gravação só vale se bate com o disco: os mesmos pedaços que estão em `chunks/`, sem nenhum repetido ou fora de ordem e sem erro do modelo no meio. Senão (e também com o servidor que reiniciou), a transcrição lê todos os pedaços e ouve tudo, como numa gravação antiga.

Sem o modelo baixado, a transcrição falha com o aviso de onde baixar, e a gravação fica guardada para transcrever depois.

## Recuperar uma gravação

Todo ditado fica guardado em `<pasta privada>/recordings/<id>/`:

```
recordings/rec-<sufixo>/
  recording.json      quando começou, quantos segundos, o estado, o texto e o erro (version: 1)
  chunks/000000.pcm   os pedaços do áudio, na ordem
```

Os estados são `recording`, `interrupted`, `transcribing`, `transcribed` e `failed`. Ao subir, o servidor marca como interrompidas as que estavam gravando ou transcrevendo quando ele parou. Um ditado cancelado também fica interrompido. O que se ouviu durante a gravação fica só na memória: um app que cai no meio de um ditado deixa a gravação interrompida, com o áudio todo no disco, e transcrevê-la de novo ouve tudo, do primeiro pedaço ao último. Transcrever de novo uma gravação (falhou, interrompida ou já transcrita) sempre ouve tudo.

Em **Configurações → Transcrição**, a lista mostra cada gravação (a mais nova primeiro) com a data, a duração, o estado e o texto. Dá para ouvir, transcrever de novo, copiar o texto e apagar. É assim que se acha um ditado que se perdeu: o app caiu no meio, a transcrição falhou, o ditado foi cancelado ou o texto não foi enviado.

## Contrato

`transcription` (`src/shared/contracts/transcription.contract.ts`): `model`, `models`, `download`, `select`, `erase`, `start`, `append`, `transcribe`, `list`, `audio`, `remove` e `cancel`. `model` devolve o estado do modelo escolhido; `models`, os dois modelos (na ordem do catálogo, cada um com o `id`, o tamanho e o estado) e o escolhido; `download` recebe o `model` (sem ele, o escolhido) e devolve o estado dele; `select` recebe o `model`, grava a escolha e devolve a lista; `erase` recebe o `model` e devolve ele já por baixar (`busy` enquanto ele baixa). O evento `transcription:changed` avisa que uma gravação, um modelo (o download, a remoção) ou a escolha mudou, e as telas releem; `transcription:heard` leva o id da gravação no ar e todo o texto ouvido dela até ali: os textos dos trechos fechados, na ordem, mais a prévia do trecho em aberto (provisório: o final sai de `transcribe`).

`cancel` recebe o id e devolve a gravação já interrompida. Uma que já estava interrompida (cancelada duas vezes, ou interrompida pela gravação seguinte) volta como está; uma sendo transcrita falha com `busy`, e uma transcrita ou que falhou, com `not-recording`. Um pedaço que chega depois ainda é guardado, sem ser ouvido.

`cancel` e `heard` entraram sem subir o `PROTOCOL`. App novo com servidor de antes deles: sem `heard`, a caixa trava sem texto provisório e o final entra ao parar; `cancel` responde `unknown-channel`, e a interface não mostra erro (a caixa já foi desfeita, e a gravação fica gravando até o próximo `start` ou o servidor subir de novo, que a marcam interrompida). App de antes com servidor novo: o evento que ele não conhece é descartado, e ele nunca chama `cancel`.

`models`, `select`, `erase` e o `model` de `download` também entraram sem subir o `PROTOCOL`. App de antes com servidor novo: `model` e `download {}` falam do modelo escolhido (o `id` a mais é ignorado), e ele não vê o Whisper. App novo com servidor de antes: `models`, `select` e `erase` respondem `unknown-channel`, e a tela de Configurações → Transcrição mostra o erro no lugar dos cartões; `download` com `model` é recusado pela validação; o ditado segue pelo `model` (o Parakeet).
