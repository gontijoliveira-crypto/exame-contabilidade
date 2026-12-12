# Apuração Assistida da CBS · Expo Contabilidade e Consultoria

Ferramenta interna do escritório para usar as APIs da Apuração Assistida da CBS, da Receita Federal
([documentação oficial](https://docs.receitafederal.gov.br/apuracao-cbs/)):

- consultar **débitos**, **créditos**, **pagamentos** e **recolhimentos como adquirente (RAD)** de uma empresa;
- **resumir o RAD** por fornecedor e período;
- gerar **DARF de RAD** (recolhimento pelo adquirente, um DARF para até 99 documentos fiscais) e
  **DARF de PCONT** (pagamento como contribuinte, por período).

Não é uma página pública: usa a credencial da empresa (ou do escritório com procuração) e lida com dados
fiscais dos clientes.

## Antes de usar

1. **Credencial.** Gere a credencial da aplicação (ClientID e Secret) no portal **Receita Integra**. O
   acesso exige certificado digital (e-CNPJ da empresa ou procuração eletrônica do representante). O
   manual está em arquivos.receitafederal.gov.br › Documentos › Técnicos › Receita Integra.
2. Copie `.env.example` para `.env` e preencha `RECEITA_CLIENT_ID` e `RECEITA_CLIENT_SECRET`. O `.env`
   nunca vai para o repositório.
3. Requer Node.js 22 ou mais novo. Não há dependências para instalar.

A credencial vale para o **estabelecimento matriz**. Para consultar um cliente, a credencial usada
precisa estar autorizada para o CNPJ dele (a Receita responde `NAO_AUTORIZADO: consumidor não autorizado
para este NI` quando não está).

## Comandos

```bash
cd apuracao-cbs
node src/cli.js ajuda

# Consultas (assíncronas): abre, espera concluir (até 30 min) e salva o arquivo em dados/
node src/cli.js consultar recolhimentos 63.334.737/0001-60
node src/cli.js consultar debitos 63334737
node src/cli.js consultar creditos 63334737
node src/cli.js consultar pagamentos 63334737

# Se a consulta passar de 30 minutos, acompanhe depois pelo tíquete
node src/cli.js situacao <tíquete>
node src/cli.js baixar <tíquete>

# Quantas consultas ainda restam hoje
node src/cli.js cota

# Resumo de um arquivo de recolhimentos (RAD) por fornecedor e período
node src/cli.js resumo-rad dados/recolhimentos-63334737-....json

# DARF de RAD: um DARF para 1 a 99 documentos (chaves de 44 posições)
node src/cli.js darf-rad 63.334.737/0001-60 35260912345678000123550010000000011000000010
# Pagamento parcial: informe ":valor" em todos os documentos
node src/cli.js darf-rad 63.334.737/0001-60 3526...0010:1500,75 3526...0029:200

# DARF de PCONT do período (com valor, pagamento parcial)
node src/cli.js darf-pcont 63.334.737/0001-60 08/2026
node src/cli.js darf-pcont 63.334.737/0001-60 08/2026 1500,75
```

Os pedidos de DARF também são assíncronos: o comando abre o pedido, acompanha a situação (até 30 min) e
mostra o valor, a data máxima de pagamento e o link do PDF. Se passar disso, use `situacao` e `baixar`
com o tíquete.

Os arquivos da Receita e os DARF gerados ficam em `dados/` (fora do repositório).

## Regras da Receita que a ferramenta respeita

- **Cota:** cada consulta (débitos, créditos, pagamentos, recolhimentos) aceita **4 chamadas por dia,
  por credencial**, reiniciando à meia-noite. A ferramenta conta o uso em `dados/cota.json` e recusa a
  5ª antes de chamar a Receita (que responderia 429). A geração de DARF não entra nessa cota.
- **Janela:** cada consulta devolve o que mudou desde a última consulta concluída, limitado aos últimos
  8 dias. Sem consulta concluída nos últimos 3 meses, começa no 1º dia do mês. Por isso, consulte com
  regularidade (por exemplo, uma vez por semana) para não perder movimentos.
- **Processamento:** até 4 horas. A ferramenta acompanha a situação a cada 30 segundos (não usa
  webhook, que exigiria um endereço HTTPS público).
- **Arquivo:** fica disponível por 48 horas; o link de download (URL assinada) é tratado como segredo e
  nunca é exibido nem gravado.
- **DARF de RAD:** de 1 a 99 chaves por pedido, sem repetição; no pagamento parcial, um valor por chave.
  A soma dos valores principais precisa ser de ao menos R$ 10,00 (quem confere é a Receita, que devolve
  `DADOS_PAGAMENTO_RAD_INVALIDOS`).
- **CNPJ:** todas as APIs recebem o CNPJ base (8 posições). A ferramenta aceita o CNPJ completo, confere
  os dígitos verificadores (inclusive do CNPJ alfanumérico) e envia só a raiz.
- **Token:** OAuth2 *client credentials* em `https://api.receitafederal.gov.br/token`, guardado e
  renovado um minuto antes de vencer.

## Situação e pontos a confirmar

Conferido com a documentação oficial em 12/12/2026 (páginas atualizadas até 11/12/2026: geração de DARF
v1.2, consultas v1.5, download v1.1).

- **Não foi testada contra a Receita.** Ainda não há credencial. Os testes automáticos (`npm test`) usam
  uma Receita de mentira que segue os campos e exemplos da documentação.
- **Teste primeiro na Produção Restrita.** Com `RECEITA_AMBIENTE=producao-restrita` as chamadas vão para
  `/prr-apuracao-cbs/v2/...`, o ambiente de testes publicado pela Receita em 11/12/2026.
- **Endereço e autenticação do token.** A documentação da Apuração da CBS só diz que o token é OAuth2
  *client credentials* e remete ao manual do Receita Integra. A ferramenta pede o token em
  `https://api.receitafederal.gov.br/token` com ClientID e Secret em `Authorization: Basic`, o padrão
  OAuth2. Confirme no manual ao gerar a credencial.
- **CNPJ e chave alfanuméricos.** A documentação define o CNPJ base como texto de 8 posições e a chave como
  texto de 44, sem dizer se aceita letras. A ferramenta aceita letras, como no CNPJ alfanumérico.
- **Webhook.** A ferramenta não usa (acompanha pela situação). Se um dia usar, a Receita testa o endereço
  com `HEAD` e recomenda liberar só o IP `189.9.61.23/32`.

## Estrutura

| Caminho | Papel |
|---|---|
| `src/cliente.js` | Token, cota, consultas assíncronas, download e DARF |
| `src/validacao.js` | CNPJ (com dígito verificador), chave do documento, valores e período |
| `src/resumo.js` | Resumo dos recolhimentos (RAD) por fornecedor e período |
| `src/cli.js` | Comandos de linha de comando |
| `test/` | Testes com os exemplos da documentação oficial |
