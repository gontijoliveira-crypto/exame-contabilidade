# Portal Contabilidade Online

Portal de autoatendimento dos clientes do escritório. O cliente entra com o e-mail e encontra, sem pedir a ninguém, guias, certidões, folha, faturamento, demonstrativos, documentos da empresa e a situação da reforma tributária (apuração assistida da CBS, RAD e PUC). Também envia arquivos, responde pendências e abre solicitações.

O repositório é público. Aqui ficam só o código e dados fictícios. Dados reais de clientes ficam apenas no Google Drive do escritório.

## Como está organizado

| Arquivo | O que é |
| --- | --- |
| `index.html`, `estilo.css`, `app.js` | A tela. Página estática, sem instalação, publicada junto com o site. |
| `config.js` | Endereço do servidor. Vazio, o portal abre em modo demonstração. |
| `demo.js` | Modo demonstração: duas empresas fictícias, guardadas só no navegador. |
| `apps-script/Nucleo.js` | Todas as regras: entrada por código, sessão, quem vê cada empresa, validação e arquivos. |
| `apps-script/Codigo.js` | Liga o núcleo ao Google Drive e ao Gmail (Google Apps Script). |
| `apps-script/Portal.html` | A tela inteira em um arquivo, para abrir pelo link do Apps Script. Gerado por `montar.js`. |
| `test/nucleo.test.js` | Testes do núcleo. |

O mesmo `Nucleo.js` roda no servidor, na demonstração e nos testes. Por isso a demonstração se comporta como o portal real, inclusive nas regras de acesso.

## Ver funcionando

Abra `portal/index.html` por um servidor local (`python3 -m http.server` dentro da pasta `portal`) ou, depois de publicado, em `https://examecontabilidade.com.br/portal/`. Enquanto `config.js` estiver sem endereço, aparecem os botões "Ver como cliente" e "Ver como escritório".

## Testes

```
cd portal
npm test
```

Não há dependências. Precisa de Node.js 20 ou mais novo.

## Como colocar no ar como painel (uma vez)

O portal inteiro cabe em um projeto de Google Apps Script, como os outros painéis do escritório. O link do aplicativo da web abre a tela, e os dados ficam no Drive da mesma conta.

1. Na conta Google do escritório, abra [script.google.com](https://script.google.com) e crie um projeto (sugestão de nome: "EXA - Portal do Cliente").
2. Crie os arquivos do projeto com o conteúdo da pasta `apps-script/`: os scripts `Nucleo` e `Codigo` e o arquivo HTML `Portal`. Em Configurações do projeto, marque "Mostrar o arquivo de manifesto" e cole o conteúdo de `appsscript.json`.
3. No editor, escolha a função `instalar` e clique em Executar. Autorize o acesso ao Drive e ao envio de e-mail. Ela cria a pasta "Portal Contabilidade Online - dados" no Drive e define o e-mail da conta como primeiro acesso de escritório.
4. Clique em Implantar, Nova implantação, tipo "App da Web". Executar como: eu. Quem pode acessar: qualquer pessoa. O endereço que termina em `/exec` é o link do painel. Ele pode ganhar um link curto, como os outros.
5. Abra o link, entre com o e-mail do escritório, cadastre as empresas em "Empresas e acessos" e depois os e-mails de cada cliente.

`apps-script/Portal.html` é gerado a partir dos arquivos da tela. Depois de mudar `index.html`, `estilo.css` ou `app.js`, rode `node montar.js` (o teste acusa se esquecer). Sempre que os arquivos de `apps-script/` mudarem, cole de novo no projeto e crie uma nova versão da implantação.

Alternativa: manter a tela no site (`examecontabilidade.com.br/portal/`) e usar o Apps Script só como servidor. Nesse caso, cole o endereço `/exec` em `apiUrl`, no arquivo `config.js`.

Propriedades opcionais do script (Configurações do projeto, Propriedades do script):

- `EMAIL_ESCRITORIO`: recebe um aviso quando o cliente envia documento, responde pendência, informa pagamento ou abre solicitação.
- `URL_PORTAL`: endereço do portal, incluído nos e-mails enviados aos clientes.
- `ADMIN_EMAIL`: e-mail que entra como escritório enquanto não há ninguém do escritório cadastrado.

Sempre que `Nucleo.js` ou `Codigo.js` mudarem, cole de novo no projeto e crie uma nova versão da implantação.

## Segurança

- Não há senha. O cliente recebe por e-mail um código de 6 números, que vale 10 minutos e uma única vez. Cinco códigos errados bloqueiam o e-mail por 15 minutos, e cada e-mail pode pedir no máximo 5 códigos a cada 15 minutos.
- A sessão vale 30 dias e fica guardada no servidor só como resumo criptográfico (SHA-256).
- Toda consulta confere no servidor se o e-mail tem acesso àquela empresa. Desativar um acesso vale na hora.
- Os arquivos ficam privados no Drive. O portal só entrega um arquivo que esteja referenciado nos dados da empresa consultada.
- Envio aceita PDF, imagem, planilha, XML, OFX, texto, Word e ZIP, até 10 MB.
- Os e-mails de aviso não levam valores nem anexos, só a informação de que há novidade.

Limites conhecidos do Apps Script: o Gmail comum envia cerca de 100 e-mails por dia (contas Workspace, cerca de 1.500), e cada chamada leva de 1 a 3 segundos.

## Reforma tributária

A área "Reforma tributária" mostra o que o escritório publica: a apuração assistida da CBS de cada período, as notas com crédito pendente ou recolhidas por RAD e os pedidos de utilização de crédito (PUC) de PIS e Cofins. Nesta versão os números são lançados pelo escritório. A integração automática com a API da Receita está no módulo `apuracao-cbs` e depende de credencial.

Os textos explicativos da tela foram escritos a partir de material público sobre a LC 214/2025 e o Decreto 12.955/2026 e devem ser revisados pelo contador responsável antes de o portal ir para os clientes.
