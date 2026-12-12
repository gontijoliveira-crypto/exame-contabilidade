/**
 * Portal Contabilidade Online: servidor em Google Apps Script.
 *
 * Este arquivo liga o núcleo (Nucleo.js) aos serviços do Google: os dados ficam
 * em arquivos JSON dentro de uma pasta do Drive, os anexos em subpastas por
 * empresa, e os códigos de entrada saem pelo Gmail da conta que publicou.
 *
 * Instalação: veja portal/README.md. Em resumo, rode a função "instalar" uma
 * vez e publique como aplicativo da web (executar como: eu; acesso: qualquer pessoa).
 * O link do aplicativo abre o portal inteiro (Portal.html), como os outros painéis.
 *
 * Propriedades do script usadas:
 *   PASTA_ID          pasta do Drive com os dados (criada por "instalar" ou no primeiro acesso)
 *   ADMIN_EMAIL       e-mail que entra como escritório no primeiro acesso
 *   EMAIL_ESCRITORIO  e-mail que recebe os avisos de movimentação dos clientes (opcional)
 *   URL_PORTAL        endereço do portal, incluído nos e-mails (opcional)
 */

/**
 * Rode uma vez pelo editor do Apps Script, para o Google pedir a autorização
 * de acesso ao Drive e ao envio de e-mail. A pasta de dados é criada aqui ou,
 * se ainda não existir, no primeiro acesso ao painel.
 */
function instalar() {
  var props = prepararInstalacao_();
  Logger.log('Pasta de dados: ' + props.getProperty('PASTA_ID'));
  Logger.log('Primeiro acesso de escritório: ' + props.getProperty('ADMIN_EMAIL'));
}

/** Garante a pasta de dados e o e-mail do primeiro acesso. Pode rodar várias vezes sem duplicar nada. */
function prepararInstalacao_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('PASTA_ID') && props.getProperty('ADMIN_EMAIL')) return props;
  var trava = LockService.getScriptLock();
  trava.waitLock(25000);
  try {
    if (!props.getProperty('PASTA_ID')) {
      var pasta = DriveApp.createFolder('Portal Contabilidade Online - dados');
      props.setProperty('PASTA_ID', pasta.getId());
    }
    if (!props.getProperty('ADMIN_EMAIL')) {
      props.setProperty('ADMIN_EMAIL', Session.getEffectiveUser().getEmail());
    }
  } finally {
    trava.releaseLock();
  }
  return props;
}

function doPost(e) {
  var resposta;
  var req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (erro) {
    req = null;
  }
  resposta = req ? portalExecutar(req) : { ok: false, erro: { codigo: 'requisicao', mensagem: 'Requisição inválida.' } };
  return ContentService.createTextOutput(JSON.stringify(resposta)).setMimeType(ContentService.MimeType.JSON);
}

/** Abre o portal como painel: o link do aplicativo da web mostra a tela inteira. */
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Portal')
    .setTitle('Contabilidade Online')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Chamada pela tela do painel (google.script.run). Mesma entrada do doPost. */
function portalExecutar(req) {
  try {
    return PortalNucleo.criar(montarAmbiente_()).executar(req);
  } catch (erro) {
    console.error(erro);
    return { ok: false, erro: { codigo: 'instalacao', mensagem: 'O portal não conseguiu abrir a pasta de dados no Drive. Rode a função "instalar" no editor e autorize o acesso.' } };
  }
}

function montarAmbiente_() {
  var props = prepararInstalacao_();
  var cache = CacheService.getScriptCache();
  var raiz = DriveApp.getFolderById(props.getProperty('PASTA_ID'));

  function subpasta(pai, nome) {
    var it = pai.getFoldersByName(nome);
    return it.hasNext() ? it.next() : pai.createFolder(nome);
  }
  function hex(bytes) {
    return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
  }
  function sha256(texto) {
    return hex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto, Utilities.Charset.UTF_8));
  }

  // Um arquivo JSON por chave, na subpasta "dados". O id do arquivo fica em cache.
  function arquivoDeDados(chave, criar) {
    var nome = chave.replace(/\//g, '__') + '.json';
    var idCache = cache.get('arq:' + nome);
    if (idCache) {
      try { return DriveApp.getFileById(idCache); } catch (e) { cache.remove('arq:' + nome); }
    }
    var pasta = subpasta(raiz, 'dados');
    var it = pasta.getFilesByName(nome);
    var arq = it.hasNext() ? it.next() : (criar ? pasta.createFile(nome, 'null', 'application/json') : null);
    if (arq) cache.put('arq:' + nome, arq.getId(), 21600);
    return arq;
  }

  return {
    config: {
      adminInicial: props.getProperty('ADMIN_EMAIL'),
      emailEscritorio: props.getProperty('EMAIL_ESCRITORIO'),
      urlPortal: props.getProperty('URL_PORTAL')
    },
    agora: function () { return Date.now(); },
    aleatorio: function (bytes) {
      // UUIDs do Apps Script vêm de um gerador seguro; o SHA-256 mistura dois deles.
      return sha256(Utilities.getUuid() + Utilities.getUuid()).slice(0, bytes * 2);
    },
    hash: sha256,
    log: function (m) { console.error(m); },
    trava: function (fn) {
      var trava = LockService.getScriptLock();
      trava.waitLock(25000);
      try { return fn(); } finally { trava.releaseLock(); }
    },
    email: function (para, assunto, corpo) {
      MailApp.sendEmail({ to: para, subject: assunto, body: corpo, name: 'Portal Contabilidade Online' });
    },
    dados: {
      ler: function (chave) {
        var arq = arquivoDeDados(chave, false);
        return arq ? JSON.parse(arq.getBlob().getDataAsString('UTF-8')) : null;
      },
      gravar: function (chave, valor) {
        arquivoDeDados(chave, true).setContent(JSON.stringify(valor));
      }
    },
    // Códigos e bloqueios (curta duração) ficam no cache; sessões ficam nas propriedades.
    kv: {
      obter: function (chave) {
        if (chave.indexOf('ses:') === 0) {
          var bruto = props.getProperty(chave);
          if (!bruto) return null;
          var s = JSON.parse(bruto);
          if (s.expira < Date.now()) { props.deleteProperty(chave); return null; }
          return s.valor;
        }
        var v = cache.get(chave);
        return v ? JSON.parse(v) : null;
      },
      definir: function (chave, valor, ttlSegundos) {
        if (chave.indexOf('ses:') === 0) {
          limparSessoesVencidas_(props);
          props.setProperty(chave, JSON.stringify({ valor: valor, expira: Date.now() + ttlSegundos * 1000 }));
        } else {
          cache.put(chave, JSON.stringify(valor), Math.min(ttlSegundos, 21600));
        }
      },
      remover: function (chave) {
        if (chave.indexOf('ses:') === 0) props.deleteProperty(chave); else cache.remove(chave);
      }
    },
    arquivos: {
      salvar: function (empresaId, pasta, nome, mime, base64) {
        var destino = subpasta(subpasta(subpasta(raiz, 'arquivos'), empresaId), pasta);
        var blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, nome);
        return destino.createFile(blob).getId();
      },
      ler: function (id) {
        var blob = DriveApp.getFileById(id).getBlob();
        return { mime: blob.getContentType(), base64: Utilities.base64Encode(blob.getBytes()) };
      }
    }
  };
}

/** Apaga sessões vencidas a cada nova entrada, para as propriedades não crescerem. */
function limparSessoesVencidas_(props) {
  var todas = props.getProperties();
  var agora = Date.now();
  Object.keys(todas).forEach(function (chave) {
    if (chave.indexOf('ses:') !== 0) return;
    try {
      if (JSON.parse(todas[chave]).expira < agora) props.deleteProperty(chave);
    } catch (e) {
      props.deleteProperty(chave);
    }
  });
}
