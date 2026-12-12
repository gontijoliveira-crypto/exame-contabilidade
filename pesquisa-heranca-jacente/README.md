# Estudo de viabilidade: localização de herdeiros em heranças jacentes no Brasil

> Pesquisa preliminar, feita em novembro de 2026. **Não é parecer jurídico.** Antes de operar,
> valide com um advogado de sucessões e consulte a OAB sobre o modelo de negócio (seção 7).
> As fontes foram reconferidas em 12/12/2026 (resultado na seção 12). Para rodar o script de
> coleta, veja a seção 13.

---

## 1. Resumo executivo

**A pergunta:** dá para monitorar os editais de heranças sem herdeiros conhecidos, achar um
parente distante e ganhar uma parte quando ele recebe a herança?

**Resposta curta: dá, é legal e o mercado existe (pequeno e informal no Brasil). Mas a janela
é estreita e há três fatores que limitam o negócio:**

1. **O "parente distante" tem limite legal.** Colaterais só herdam até o **4º grau**: irmãos,
   sobrinhos, tios, sobrinhos-netos, tios-avós e **primos-irmãos** (filhos de tios). Primo de
   segundo grau (6º grau) **não herda nada** (CC, art. 1.839).
2. **O colateral tem prazo fatal.** Se não se habilitar no processo **até a sentença de
   vacância**, ele perde o direito, mesmo com o processo ainda aberto (CC, art. 1.822, parágrafo
   único). Pela lei, a vacância pode ser declarada **1 ano após o primeiro edital** (CPC, art.
   743). Na prática os processos levam muitos anos, e isso amplia a janela.
3. **Já existe quem procure.** O curador, o juiz e o Ministério Público têm o dever de procurar
   herdeiros (vizinhos, bancos, redes sociais). Os herdeiros fáceis de achar costumam aparecer
   sem ajuda. O valor do serviço está nos casos difíceis: famílias de imigrantes, parentes
   rompidos ou espalhados, pessoas idosas sem filhos.

**O mercado é real e deve crescer** com o envelhecimento da população e mais pessoas sem
filhos. Um levantamento do g1 (nov/2025), feito via Lei de Acesso à Informação e só com a
União e as 27 capitais, achou **ao menos 179 imóveis, cerca de R$ 219 milhões**, incorporados
ao poder público entre 2020 e 2025. Como cobre só capitais e só imóveis, é um **piso**.

**Recomendação:** vale um **piloto barato de 90 dias** (seção 10), começando pela triagem de
editais em 3 a 5 tribunais. O objetivo é medir quantos casos têm patrimônio relevante **e**
herdeiro localizável antes da vacância. Para uma empresa de contabilidade, há serviços vizinhos
com mais volume e menos risco: inventários atrasados, valores esquecidos de falecidos e
regularização de imóveis (seção 9). Eles podem ser a base do negócio, com a herança jacente
como linha "premium".

---

## 2. Como funciona juridicamente

### 2.1 Conceitos

| Termo | O que é | Base legal |
|---|---|---|
| **Herança jacente** | A pessoa morre sem testamento e sem herdeiro conhecido. Os bens são arrecadados e ficam com um curador enquanto se procuram herdeiros. | CC arts. 1.819–1.820; CPC arts. 738–740 |
| **Herança vacante** | Ninguém se habilitou no prazo, e o juiz declara a vacância. Os bens vão ao poder público, primeiro em propriedade resolúvel. | CC art. 1.820; CPC art. 743 |
| **Incorporação definitiva** | 5 anos após a **abertura da sucessão** (a morte), os bens passam ao domínio do **Município** ou do DF (ou da União, em território federal). | CC art. 1.822 |
| **Renúncia geral** | Se todos os herdeiros chamados renunciam, a herança é declarada vacante direto. | CC art. 1.823 |

O Estado **não é herdeiro**: ele não recebe os bens no momento da morte (não há *saisine*), só
com a sentença de vacância. Por isso o STJ admite **usucapião** dos bens enquanto a herança
ainda está jacente (REsp 36.959/SP; REsp 253.719/RJ). Esse risco reduz o patrimônio
disponível, como no caso do inquilino que tentou usucapir imóveis em Copacabana (seção 3).

### 2.2 Linha do tempo do processo

```
Morte ──► Arrecadação dos bens ──► Edital ──► 6 meses ──► 1 ano ──► Sentença de vacância ──► 5 anos da morte
(abertura   (juiz, curador,          (1ª pub.)  prazo p/     sem          (colaterais perdem          (bens ao Município
 sucessão)   inventário dos bens)               habilitar   habilitado    o direito aqui)             em definitivo)
```

- **Arrecadação (CPC 738–740):** o juiz da comarca do último domicílio arrecada os bens e
  nomeia um curador. Pode haver busca de documentos, depoimentos de vizinhos e ofícios a bancos.
- **Edital (CPC 741):** é publicado na internet, no site do tribunal e na **Plataforma de
  Editais do CNJ**, por 3 meses (ou 3 vezes no diário oficial, com 1 mês de intervalo). Ele
  convoca sucessores a se habilitarem em **6 meses da primeira publicação**. Se houver sucessor
  em lugar conhecido, ele é citado pessoalmente. Hoje os editais também saem no **DJEN (Diário
  de Justiça Eletrônico Nacional)**.
- **Vacância (CPC 743):** é declarada **1 ano após a primeira publicação** se não houver
  herdeiro habilitado nem habilitação pendente. Depois do trânsito em julgado, cônjuge,
  companheiro, herdeiros necessários e credores só podem reclamar **por ação direta**.
- **Na prática:** os prazos se esticam muito. No caso Yvonne Gurjão (RJ) a morte foi em 2016 e
  a vacância só saiu em out/2024, quase 9 anos depois. **A janela real costuma ser de anos, não
  de meses.**

### 2.3 Quem herda: ordem da vocação hereditária (CC art. 1.829)

1. Descendentes (com cônjuge, conforme o regime de bens)
2. Ascendentes (com cônjuge)
3. Cônjuge ou companheiro sobrevivente
4. **Colaterais até o 4º grau** (art. 1.839). Os mais próximos excluem os mais remotos (art.
   1.840), com uma exceção: sobrinhos herdam no lugar de irmão já falecido (direito de
   representação). Irmão bilateral recebe o dobro do unilateral (art. 1.841). Sobrinhos têm
   preferência sobre tios (art. 1.843).
5. Na falta de todos: o **Município** (herança vacante).

**Como contar o grau colateral:** suba do falecido até o ancestral comum e desça até o parente,
contando uma geração por degrau.

| Parente | Grau | Herda? |
|---|---|---|
| Irmão | 2º | Sim |
| Sobrinho, tio | 3º | Sim |
| Sobrinho-neto, tio-avô, **primo-irmão** | 4º | Sim (último grau) |
| Primo de 2º grau, filho de primo | 5º–6º | **Não** |

> **Consequência para o negócio:** o "parente distante" alvo é quase sempre um **primo-irmão,
> sobrinho-neto ou tio-avô**. Para achá-los, a pesquisa genealógica precisa reconstruir **os
> pais e os avós do falecido** e todos os seus descendentes.

### 2.4 Os dois prazos que importam

| Tipo de herdeiro | Até quando pode reclamar | Base |
|---|---|---|
| **Colaterais** (o caso típico do "parente distante") | **Até a sentença de vacância.** Depois disso, ficam excluídos. | CC 1.822, parágrafo único |
| Descendentes, ascendentes, cônjuge e companheiro | Por ação direta, até 5 anos da abertura da sucessão | CC 1.822, caput; CPC 743 §2º |

Há divergência entre autores sobre o termo inicial dos 5 anos (morte ou vacância). O texto
legal fala em "abertura da sucessão". **Verifique a jurisprudência do TJ local em cada caso.**

### 2.5 Projeto de lei relevante

O **PL 1.504/2019** (Senado) destina os bens vacantes a saúde, educação e assistência social, e
permite cedê-los a entidades filantrópicas. Foi aprovado na CCJ do Senado em 27/11/2024 e
enviado à Câmara em 10/12/2024. Não encontramos tramitação posterior. Ele não muda os direitos
dos herdeiros, mas mostra que as prefeituras estão cada vez mais atentas a esses bens.

---

## 3. Existe mesmo? Evidências e casos reais

**Dados (g1, nov/2025, via LAI à União e às 27 capitais):**
- Ao menos **179 imóveis** incorporados ao poder público entre 2020 e 2025, em **14 estados**
  (AL, CE, ES, MG, MS, PA, PE, PR, RJ, RN, RR, RS, SC, SP).
- Valor estimado de **R$ 219 milhões**, ou cerca de **R$ 1,2 milhão por imóvel** em média.
- A procuradora Priscilla Paoliello de Sarti, autora de *A Herança Jacente e Vacante*, diz que há
  "um aumento desses casos decorrentes do envelhecimento da população".
- Uma pesquisa antiga da Prefeitura de São Paulo registrou **486 processos** de supostos
  herdeiros e credores contestando imóveis já passados ao município. Isso mostra que há
  demanda, mas muitos chegam tarde ou sem prova.

**Casos concretos:**

| Caso | Patrimônio | O que aconteceu |
|---|---|---|
| Yvonne Gurjão, Copacabana (RJ). Morreu em 2016, aos 93 anos | 2 apartamentos e R$ 431 mil em conta | Vacância em out/2024. Uma **"prima distante" se apresentou, mas não comprovou o vínculo**. Os imóveis irão a leilão pela prefeitura. |
| Grazyna Rokicka, polonesa, Copacabana. Morreu em 1998 | 4 imóveis | Transferidos ao município em 2022. O inquilino tentou usucapião e perdeu. **Estrangeira: os parentes provavelmente estavam na Polônia.** |
| Fazenda Baronesa, Palmeira (PR) | Cerca de R$ 17,2 milhões | Hoje ocupada pelo Exército. |
| Maria da Conceição G. Pereira, Recife. Morreu em 2013, aos 102 anos | 2 imóveis | Um virou centro para idosos, o outro foi para a União. |
| Castelinho da Rua Apa (SP) | Cerca de R$ 3 milhões | Cedido a uma ONG. |

**Lições dos casos:**
- O **público típico** é de idosos muito longevos, sem filhos, frequentemente **imigrantes ou
  filhos de imigrantes**. Os parentes estão no exterior ou em ramos da família que perderam
  contato.
- O caso da "prima distante" mostra o ponto central: **não basta ser parente, é preciso provar
  documentalmente o vínculo até o 4º grau, e a tempo.** É aí que um serviço profissional de
  genealogia agrega valor.

**No exterior** a atividade é madura. No Reino Unido o governo publica a lista de heranças sem
herdeiros (*Bona Vacantia*) e há empresas de "heir hunting" estabelecidas. Nos EUA existem os
*heir finders*. No Brasil **não há lista centralizada nem setor organizado**. É difícil
começar, mas quem montar o processo de monitoramento sai na frente.

---

## 4. Onde encontrar as oportunidades (fontes de editais e processos)

| Fonte | O que traz | Como usar |
|---|---|---|
| **DJEN** (comunica.pje.jus.br) | Publicações e editais de todos os tribunais que aderiram | Busca textual "herança jacente". Tem API (o script `scripts/coletar_editais.py` automatiza a busca; precisa rodar de conexão brasileira). |
| **Plataforma de Editais do CNJ** | Editais previstos no CPC 741 | Consulta manual |
| **DataJud** (API pública do CNJ) | Metadados de processos: número, classe "Herança Jacente", vara, datas e movimentos | **Dimensionar o mercado** (casos por estado e por ano) e acompanhar a fase de cada processo. Também no script. |
| **Consulta processual dos TJs** (e-SAJ, PJe, eproc) | Íntegra das peças, quando o processo é público | Ver o auto de arrecadação (**lista e valor dos bens**) e o nome, a filiação e a naturalidade do falecido. |
| **Diários oficiais municipais** (ex.: Querido Diário, da Open Knowledge Brasil) | Atos de incorporação de bens vacantes | Sinal de casos já perdidos para colaterais. Ainda servem para herdeiros necessários, por ação direta. |
| **Jusbrasil / diários antigos** | Histórico de publicações | Encontrar processos antigos ainda sem vacância |

**Triagem sugerida para cada edital:**
1. Fase do processo: já houve sentença de vacância? Se sim, descarte para colaterais.
2. Patrimônio, pelo auto de arrecadação: imóveis, contas, veículos. Descarte o que estiver
   abaixo de um piso (ex.: R$ 200 mil).
3. Dados do falecido: nome completo, **nome dos pais**, data e local de nascimento,
   nacionalidade, estado civil.
4. Riscos: usucapião em curso, dívidas, IPTU atrasado, ocupantes, testamento (consulte a
   CENSEC).

---

## 5. Como achar o parente distante (pesquisa genealógica)

### 5.1 Método

1. Pela certidão de óbito do falecido, obtenha o nome dos **pais**, a naturalidade e o estado
   civil.
2. Pela certidão de nascimento e de casamento dos **pais**, chegue aos **avós**.
3. Desça a árvore. Irmãos e sobrinhos vêm dos pais. Tios, primos-irmãos e sobrinhos-netos vêm
   dos avós.
4. Para cada ramo, localize o parente vivo **mais próximo**: a classe mais próxima exclui a
   mais remota.
5. Monte a **cadeia de certidões** que comprova o vínculo. É ela que vai para o processo.

### 5.2 Fontes

| Fonte | Uso |
|---|---|
| **Registro Civil / CRC Nacional** (registrocivil.org.br) | Certidões de nascimento, casamento e óbito em todo o país, emitidas online |
| **FamilySearch** (gratuito) | Grande acervo brasileiro: registros paroquiais (batismos, casamentos), registros civis antigos e imigração |
| **Arquivo Público do Estado de SP / Memorial do Imigrante** | Listas de bordo e registros da Hospedaria de Imigrantes |
| **Arquivo Nacional (SIAN)** | Entradas de estrangeiros, naturalizações |
| **CENSEC** (Colégio Notarial) | Verifica se há **testamento**. Se houver, o caso muda completamente. |
| **Inventários antigos dos pais e avós do falecido** | Muitas vezes listam todos os irmãos e seus filhos. **Uma das fontes mais valiosas.** |
| Cemitérios, obituários, jornais antigos, redes sociais | Localizar descendentes vivos |
| Consulados e cartórios estrangeiros, com apostila de Haia | Parentes no exterior. Os documentos precisam de apostila e tradução juramentada. |

### 5.3 Prova

A habilitação é feita **por advogado** no próprio processo de herança jacente, com a cadeia de
certidões. Em geral a prova é documental. DNA só entra em casos específicos. Divergências de
grafia em nomes, comuns em famílias de imigrantes, podem exigir **retificação de registro**.
Isso leva tempo, e o tempo compete com o prazo da vacância.

---

## 6. Modelo de negócio

### 6.1 Como empresas desse tipo ganham dinheiro

| Modelo | Como funciona | Prós | Contras |
|---|---|---|---|
| **A. Contrato de êxito com o herdeiro** (mais comum) | Uma empresa de pesquisa genealógica revela o caso ao herdeiro e cobra um **percentual do que ele receber**. O herdeiro contrata um advogado, que pode ser parceiro. | Não exige capital, e o risco do processo fica com o herdeiro | Percentual alto pode ser anulado ou reduzido (lesão, CC 157). O herdeiro pode tentar "pular" a empresa depois de saber do caso. |
| **B. Cessão de direitos hereditários** | A empresa (ou um investidor) **compra a quota** do herdeiro com desconto, por escritura pública (CC 1.793). | Margem alta, controle do caso | Exige capital, ITCMD e custos. Coerdeiros têm preferência (CC 1.794–1.795). Risco de perder o caso. |
| **C. Serviço pago por demanda** | Pesquisa genealógica para escritórios de advocacia, curadores ou herdeiros que já sabem do caso | Receita previsível | Ticket baixo |

No exterior os percentuais de êxito costumam ficar entre **15% e 40%**, conforme a dificuldade
(referência geral do setor, não verificada nesta pesquisa). No Brasil, os tribunais aceitam
honorários *quota litis*, mas já consideraram **abusivos 50%** (TJ-PR). Um patamar defensável
fica entre **10% e 30%**, com contrato claro e sem cobrança antecipada.

### 6.2 Proteções contratuais essenciais
- Acordo de confidencialidade **antes** de revelar o processo, para que o herdeiro não possa
  "pular" a empresa.
- Remuneração **só no êxito**, paga quando o herdeiro efetivamente recebe.
- Cláusula de despesas: quem paga certidões, traduções e retificações.
- Advogado **escolhido pelo herdeiro**, mesmo que indicado pela empresa.

---

## 7. Riscos legais e éticos (ponto crítico)

| Risco | Detalhe | Mitigação |
|---|---|---|
| **Exercício da advocacia** | Só advogado representa em juízo e presta consultoria jurídica (Lei 8.906/94, art. 1º). | A empresa faz **pesquisa**. A parte jurídica fica com advogado contratado pelo herdeiro. |
| **Captação de clientela** | O Código de Ética da OAB proíbe ao advogado oferecer serviços a quem não pediu. Se o dono da operação for advogado, a abordagem ativa ao herdeiro é risco disciplinar. | Separar a empresa de pesquisa do escritório. **Consultar formalmente a OAB local** sobre o modelo. |
| **LGPD** | A operação trata dados de parentes vivos. | Bases legais: exercício regular de direitos em processo (art. 7º, VI) e legítimo interesse (art. 7º, IX). Coletar o mínimo, registrar o uso e descartar o que não servir. |
| **Confusão com golpe** | O "golpe da herança" (aviso de herança + "taxa de liberação" via Pix) é muito conhecido. A abordagem legítima se parece com ele. | **Nunca cobrar antecipado.** Mostrar o número do processo, que o herdeiro pode conferir no site do tribunal. CNPJ, site e materiais profissionais. Contato formal por carta. |
| **Lesão / cláusula abusiva** | Percentual excessivo pode ser reduzido ou anulado. | Percentual proporcional à dificuldade e ao valor |
| **Prazo** | Vacância declarada antes da habilitação: colateral excluído | Priorizar processos novos e pedir habilitação o quanto antes. Habilitação pendente impede a vacância (CPC 743). |
| **Patrimônio "evapora"** | Usucapião, dívidas, IPTU, depreciação, custos do curador | Diligência no auto de arrecadação |
| **Concorrência do próprio Estado** | O curador e o juiz já procuram herdeiros | Focar em casos difíceis: imigrantes, famílias dispersas |

---

## 8. Viabilidade econômica (cenários ilustrativos)

> Os números abaixo são **hipóteses para dimensionamento, não dados medidos**. O piloto da
> seção 10 serve justamente para trocar essas hipóteses por números reais.

**Funil por ano:**

| Etapa | Pessimista | Base | Otimista |
|---|---|---|---|
| Editais ou processos triados | 100 | 200 | 400 |
| Com patrimônio acima de R$ 200 mil e sem vacância | 25% | 30% | 35% |
| Com herdeiro até o 4º grau localizável e comprovável | 20% | 30% | 40% |
| Herdeiro assina contrato | 40% | 50% | 60% |
| **Casos fechados** | **2** | **9** | **34** |
| Patrimônio líquido médio do caso | R$ 500 mil | R$ 800 mil | R$ 1,2 mi |
| Fatia média do(s) herdeiro(s) cliente(s) no patrimônio | 50% | 60% | 70% |
| Percentual da empresa | 15% | 20% | 25% |
| **Receita (recebida em 2 a 5 anos)** | **R$ 75 mil** | **R$ 864 mil** | **R$ 7,1 mi** |

**Custos estimados:**
- Pesquisa por caso aprofundado: de R$ 3 mil a R$ 15 mil (certidões a cerca de R$ 50–150 cada,
  pesquisador, viagens; tradução e apostila em casos internacionais).
- Triagem: de 1 a 2 horas por edital. Pode ser parcialmente automatizada (script do DJEN e
  leitura das peças).
- Estrutura: pesquisador genealógico, advogado parceiro, contratos, ferramentas.

**Principais conclusões econômicas:**
1. **Prazo de recebimento longo.** O dinheiro entra só quando o herdeiro recebe, em geral 2 a 5
   anos depois. Isso exige **capital de giro** ou uma receita paralela.
2. **Resultado concentrado.** Poucos casos grandes pagam a operação. Por isso o patrimônio
   mínimo na triagem é decisivo.
3. **A variável mais incerta é a taxa de herdeiros localizáveis antes da vacância.** É o que o
   piloto precisa medir.
4. **Ponto de equilíbrio (cenário base):** com custo fixo anual de cerca de R$ 250 mil, bastam
   de 3 a 4 casos médios por ano. Só que o caixa fica negativo nos primeiros 2 anos.

---

## 9. Oportunidades vizinhas (mais volume, menos risco)

Para uma **empresa de contabilidade e consultoria**, estes serviços aproveitam a mesma
competência (sucessões, documentação, pesquisa) e podem financiar a operação de herança jacente:

| Serviço | Por que é bom |
|---|---|
| **Inventários atrasados ou nunca feitos** | Mercado enorme: imóveis "em nome do falecido" há décadas. O inventário extrajudicial em cartório (Lei 11.441/2007) foi ampliado pela Resolução CNJ 571/2024, que passou a admitir herdeiros menores ou incapazes em certas condições. A contabilidade cuida de ITCMD, avaliação, declaração de espólio e partilha. |
| **Valores a Receber (SVR – Banco Central)** | O Banco Central permite que herdeiros consultem valores esquecidos de falecidos em bancos. É um serviço simples e rápido. |
| **PIS/PASEP, FGTS e restituições de IR de falecidos** | Lei 6.858/80: valores pagos a dependentes ou herdeiros por alvará |
| **Declaração final de espólio e ITCMD** | Serviço contábil e fiscal clássico. A Reforma Tributária (EC 132/2023) tornou o ITCMD progressivo, e o planejamento ganhou importância. |
| **Planejamento sucessório e testamento** | O lado preventivo: evita que a herança vire jacente. Público: idosos sem filhos. |
| **Pesquisa genealógica para cidadania europeia** | Usa as mesmas fontes (certidões, imigração) e tem demanda alta e recorrente |

---

## 10. Plano de validação (piloto de 90 dias)

| Semana | Atividade | Entregável |
|---|---|---|
| 1–2 | Rodar `python3 scripts/coletar_editais.py datajud` (seção 13) para dimensionar casos por estado e ano. Escolher de 3 a 5 TJs (ex.: SP, RJ, MG, PR, RS, estados com muita imigração). | Mapa do mercado |
| 1–2 | Consulta à OAB e parecer de um advogado de sucessões sobre o modelo (seção 7) | Parecer |
| 3–6 | Rodar `python3 scripts/coletar_editais.py djen --dias 180`. Ler os processos e triar com a planilha da seção 4. | Lista de 20 a 40 casos com fase e patrimônio |
| 5–10 | Pesquisa genealógica em 5 a 10 casos selecionados | Taxa real de localização e custo real por caso |
| 9–12 | Abordar 2 ou 3 herdeiros localizados, com o contrato validado | Taxa de conversão |
| 12 | Recalcular a seção 8 com os números reais | Decisão: seguir, ajustar ou parar |

**Critérios de decisão sugeridos:** seguir se, no piloto, **pelo menos 20% dos casos triados**
tiverem patrimônio relevante **e** herdeiro comprovável antes da vacância, com custo de
pesquisa abaixo de R$ 10 mil por caso.

**Orçamento do piloto:** de R$ 15 mil a R$ 40 mil (parecer jurídico, certidões e horas de
pesquisa).

---

## 11. Conclusão

- **Legalidade:** sim. Qualquer herdeiro até o 4º grau pode se habilitar, e ajudá-lo a se
  encontrar é atividade legítima, desde que a parte jurídica fique com advogado e não haja
  cobrança antecipada.
- **Possibilidade real de achar o parente:** sim, mas só **primos-irmãos, sobrinhos-netos e
  tios-avós (ou mais próximos)**, e só **até a sentença de vacância**. A dificuldade está na
  prova documental e no prazo.
- **Viabilidade:** **promissora, mas não comprovada.** O negócio depende de uma taxa de sucesso
  que ninguém mediu no Brasil. Isso é ao mesmo tempo o risco e a oportunidade, porque ninguém
  organizou esse mercado ainda.
- **Estratégia recomendada:** fazer o piloto de 90 dias e, em paralelo, oferecer os serviços
  vizinhos da seção 9, que geram caixa e usam a mesma competência.

---

## 12. Fontes

**Legislação:** Código Civil (Lei 10.406/2002), arts. 1.784, 1.793–1.795, 1.819–1.823,
1.829, 1.839–1.843. CPC (Lei 13.105/2015), arts. 738–743. Lei 8.906/94 (Estatuto da OAB). LGPD
(Lei 13.709/2018). Lei 6.858/80. Lei 11.441/2007. Resolução CNJ 571/2024.

**Artigos e reportagens consultados:**
- [ConJur – Apropriação de herança vacante pelo poder público é fenômeno crescente (19/12/2025)](https://conjur.com.br/2025-dez-19/apropriacao-de-heranca-vacante-pelo-poder-publico-e-fenomeno-crescente/)
- [g1 – Herança jacente: lista de bens que ficaram com o poder público (17/11/2025)](https://g1.globo.com/economia/noticia/2025/11/17/heranca-jacente-heranca-vacante-lista-bens-poder-publico.ghtml) (lido via republicação em [Noroeste News](https://www.noroestenews.com/2025/11/apartamentos-na-praia-fazendas-conta.html))
- [Correio Braziliense – Sem herdeiros nem testamento, a herança passa ao município](https://www.correiobraziliense.com.br/cbradar/sem-herdeiros-nem-testamento-a-heranca-passa-ao-municipio-cinco-anos-apos-a-morte-como-funcionam-a-heranca-jacente-e-a-vacante-no-codigo-civil/)
- [Enciclopédia Jurídica PUC-SP – Herança jacente e herança vacante](https://enciclopediajuridica.pucsp.br/verbetes/heranca-jacente-e-heranca-vacante/)
- [Jus.com.br – O ente estatal na vocação sucessória](https://jus.com.br/artigos/23207/o-ente-estatal-na-vocacao-sucessoria-notas-acerca-da-heranca-jacente-e-a-heranca-vacante/2)
- [Jus.com.br – Usucapião de bens imóveis da herança jacente](https://jus.com.br/artigos/25134/a-usucapiao-de-bens-imoveis-que-compoem-a-heranca-jacente/2)
- [Jus.com.br – Breve análise sobre herança jacente e vacante](https://jus.com.br/artigos/74784/breve-analise-sobre-os-institutos-da-heranca-jacente-e-vacante-a-luz-do-ordenamento-juridico-brasileiro/2)
- [Senado – PL 1.504/2019](https://www25.senado.leg.br/web/atividade/materias/-/materia/135732) e [Rádio Senado (28/11/2024)](https://www12.senado.leg.br/radio/1/noticia/2024/11/28/herancas-nao-reclamadas-serao-destinadas-a-saude-educacao-e-assistencia-social)
- [Publicidade Imobiliária – SP faz devassa em imóveis deixados sem herdeiros](https://publicidadeimobiliaria.com/sp-faz-devassa-em-imoveis-deixados-sem/)
- [CNJ – Comunicações processuais (DJEN e Plataforma de Editais)](https://www.cnj.jus.br/programas-e-acoes/processo-judicial-eletronico-pje/comunicacoes-processuais/)
- [TJMG – Comunicação por edital no PJe](https://www.tjmg.jus.br/portal-tjmg/acoes-e-programas/gestao-de-primeira/processo-judicial-eletronico-fluxo-unificado-civel/comunicacao-por-edital-pje-8ACC82F9939F6E900193B165BE7809D2-00.htm)
- [TJMG – Acórdão sobre cessão onerosa de direitos hereditários e escritura pública](https://www8.tjmg.jus.br/themis/baixaDocumento.do?tipo=1&numeroVerificador=1000023051250100120233195176)
- [Jusbrasil – Jurisprudência sobre honorários quota litis](https://www.jusbrasil.com.br/jurisprudencia/busca?q=contrato+de+honor%C3%A1rios+quota+litis)
- [ESET (antigo WeLiveSecurity) – Golpe da herança milionária (31/03/2025)](https://www.eset.com/blog/pt/casa/seguranca-digital/novo-golpe-de-phishing-no-instagram-promete-heranca-milionaria/)
- [Walter Investigador – Localização de herdeiros](https://www.walterinvestigador.com.br/site/localizacao-de-herdeiros-como-encontrar-parentes-distantes)

**Conferência dos links (12/12/2026):**
- **Abriram e o conteúdo confere com o que o relatório cita:** ConJur, Noroeste News
  (republicação da reportagem do g1, com os números e os casos da seção 3), Correio Braziliense,
  Enciclopédia Jurídica PUC-SP, os três artigos do Jus.com.br, a página do PL 1.504/2019 no
  Senado (última movimentação continua sendo o envio à Câmara em 10/12/2024), Rádio Senado,
  Publicidade Imobiliária (os 486 processos são de uma reportagem de 30/03/2011), as duas
  páginas do TJMG e o artigo da ESET.
- **Link atualizado:** o artigo do WeLiveSecurity mudou para o blog da ESET. O endereço antigo
  ainda redireciona, mas a lista acima já aponta para o novo.
- **Não foi possível abrir a partir do ambiente de conferência (fora do Brasil, com acesso
  automatizado):** a reportagem original do g1, a página de comunicações processuais do CNJ, a
  wiki do DataJud, a busca do Jusbrasil e o site Walter Investigador. Isso não indica que
  estejam fora do ar: os sites do CNJ e o g1 costumam recusar esse tipo de acesso. Confira
  esses cinco no navegador.
- O artigo do Jus.com.br sobre usucapião cita o REsp 36.959/SP. O REsp 253.719/RJ, mencionado
  na seção 2.1, não aparece nele e deve ser conferido direto no site do STJ.

**Lacunas desta pesquisa (verificar):**
- Número oficial de processos de herança jacente por ano. As APIs do DataJud estavam
  sobrecarregadas e a do DJEN bloqueia acessos de fora do Brasil, por isso o script fica para
  rodar no Brasil.
- Andamento do PL 1.504/2019 na Câmara depois de dez/2024. Em 12/12/2026 a página do Senado
  seguia sem novidade e não localizamos o número que o projeto recebeu na Câmara.
- Posição atual do STJ sobre o termo inicial dos 5 anos (REsp 445.653/RS e posteriores).
- Percentuais praticados por empresas brasileiras de localização de herdeiros.

---

## 13. Como rodar o script de coleta

O script `scripts/coletar_editais.py` consulta duas fontes públicas do CNJ e grava planilhas
CSV na pasta `dados/` (que fica fora do Git).

**O que você precisa:**
- Python 3.9 ou mais novo. Não é preciso instalar nenhuma biblioteca.
- **Conexão de internet no Brasil.** A API do DJEN recusa acessos de fora do país.

**Comandos** (rode de dentro da pasta `pesquisa-heranca-jacente/`):

```bash
# 1. Tamanho do mercado: processos da classe "Herança Jacente" por tribunal e ano (DataJud)
python3 scripts/coletar_editais.py datajud

# O mesmo, só para alguns tribunais (mais rápido, bom para um primeiro teste)
python3 scripts/coletar_editais.py datajud --tribunais tjsp,tjrj,tjmg

# 2. Triagem: publicações do DJEN que mencionam "herança jacente" nos últimos 30 dias
python3 scripts/coletar_editais.py djen --dias 30

# Ajuda
python3 scripts/coletar_editais.py --help
```

No Windows, use `python` ou `py` no lugar de `python3`.

**Arquivos gerados:**

| Arquivo | Colunas | Como ler |
|---|---|---|
| `dados/datajud_heranca_jacente_por_ano.csv` | tribunal, ano, processos | Uma linha `TOTAL` por tribunal e uma linha por ano de ajuizamento. `ERRO` significa que o tribunal não respondeu depois de 5 tentativas. |
| `dados/djen_heranca_jacente_<início>_<fim>.csv` | tribunal, data, tipo, classe, processo, orgao, link, trecho | Uma linha por publicação, com os primeiros 600 caracteres do texto. É a lista de entrada da triagem da seção 4. |

Os CSV estão em UTF-8. No Excel, abra por **Dados > De Texto/CSV** para os acentos saírem certos.

**Problemas comuns:**

| Mensagem | Causa provável | O que fazer |
|---|---|---|
| `Falha ao consultar o DJEN` ou `acesso negado (HTTP 403)` | Acesso de fora do Brasil, VPN ou servidor em nuvem | Rodar de uma conexão brasileira comum |
| `O DataJud recusou o acesso (HTTP 401)` | O CNJ trocou a chave pública | Copiar a chave nova da [wiki do DataJud](https://datajud-wiki.cnj.jus.br/api-publica/acesso) e rodar com `DATAJUD_API_KEY="chave" python3 scripts/coletar_editais.py datajud` |
| `tentativa N falhou ... aguardando` | API sobrecarregada | Esperar. O script tenta de novo sozinho, com intervalos maiores. |

**O que foi testado (12/12/2026):** os dois comandos foram executados do início ao fim contra
um servidor de teste local que imita as respostas das duas APIs, e geraram os CSV corretamente.
A chamada às APIs reais **não pôde ser testada**, porque o ambiente de teste fica fora do
Brasil e sem acesso aos servidores do CNJ. Na primeira execução real, confirme que os nomes dos
campos e a chave pública do DataJud continuam os mesmos.
