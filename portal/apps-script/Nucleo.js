/**
 * Núcleo do Portal Contabilidade Online.
 *
 * Toda a regra do portal fica aqui: entrada por código, sessão, quem pode ver
 * cada empresa, validação do que é gravado e entrega de arquivos. O arquivo não
 * usa nenhum serviço do Google diretamente. Ele recebe um "ambiente" (amb) com
 * as funções de armazenamento, e-mail, relógio e sorteio. Assim o mesmo código
 * roda em três lugares:
 *   - no Google Apps Script (Codigo.js monta o ambiente com Drive e Gmail);
 *   - no navegador, em modo demonstração (demo.js monta um ambiente em memória);
 *   - nos testes (test/nucleo.test.js).
 *
 * Valores em dinheiro são sempre inteiros em centavos.
 * Datas são texto AAAA-MM-DD e competências são texto AAAA-MM.
 */
var PortalNucleo = (function () {
  'use strict';

  var DIA = 86400;
  var LIMITES = {
    codigoTtl: 600,            // código de entrada vale 10 minutos
    sessaoTtl: 30 * DIA,       // sessão vale 30 dias
    tentativas: 5,             // códigos errados antes do bloqueio
    bloqueioTtl: 900,          // bloqueio de 15 minutos
    pedidosCodigo: 5,          // pedidos de código por janela
    janelaPedidos: 900,
    arquivoBase64Max: 14 * 1024 * 1024, // cerca de 10 MB de arquivo
    registroMax: 1000
  };
  var EXTENSOES = ['pdf', 'png', 'jpg', 'jpeg', 'xls', 'xlsx', 'csv', 'xml', 'zip', 'doc', 'docx', 'txt', 'ofx'];

  function campo(nome, rotulo, tipo, extra) {
    var c = { nome: nome, rotulo: rotulo, tipo: tipo };
    if (extra) for (var k in extra) c[k] = extra[k];
    return c;
  }
  var OBR = { obrigatorio: true };
  function opc(lista, obrigatorio) { return { opcoes: lista, obrigatorio: !!obrigatorio }; }

  /**
   * Coleções de cada empresa. "arquivos" lista os anexos aceitos.
   * "cliente" indica o que o cliente pode criar por conta própria.
   */
  var COLECOES = {
    guias: {
      rotulo: 'Guia', plural: 'Impostos e guias',
      campos: [
        campo('tributo', 'Tributo', 'texto', OBR),
        campo('competencia', 'Competência', 'mes', OBR),
        campo('vencimento', 'Vencimento', 'data', OBR),
        campo('valor', 'Valor', 'valor', OBR),
        campo('status', 'Situação', 'opcao', opc([['aberta', 'Em aberto'], ['paga', 'Paga']])),
        campo('pagaEm', 'Paga em', 'data'),
        campo('linhaDigitavel', 'Linha digitável ou Pix copia e cola', 'texto'),
        campo('obs', 'Observação', 'textoLongo')
      ],
      arquivos: [['guia', 'Guia (PDF)'], ['comprovante', 'Comprovante']]
    },
    certidoes: {
      rotulo: 'Certidão', plural: 'Certidões',
      campos: [
        campo('nome', 'Certidão', 'texto', OBR),
        campo('situacao', 'Situação', 'opcao', opc([['negativa', 'Negativa'], ['positiva_negativa', 'Positiva com efeito de negativa'], ['positiva', 'Positiva'], ['em_emissao', 'Em emissão']], true)),
        campo('emissao', 'Emissão', 'data'),
        campo('validade', 'Validade', 'data'),
        campo('obs', 'Observação', 'textoLongo')
      ],
      arquivos: [['arquivo', 'Certidão (PDF)']]
    },
    folha: {
      rotulo: 'Folha', plural: 'Folha de pagamento',
      campos: [
        campo('competencia', 'Competência', 'mes', OBR),
        campo('tipo', 'Tipo', 'opcao', opc([['mensal', 'Folha mensal'], ['adiantamento', 'Adiantamento'], ['decimo_terceiro', '13º salário'], ['ferias', 'Férias'], ['rescisao', 'Rescisão'], ['pro_labore', 'Pró-labore']], true)),
        campo('funcionarios', 'Funcionários', 'inteiro'),
        campo('bruto', 'Total bruto', 'valor'),
        campo('liquido', 'Líquido a pagar', 'valor'),
        campo('encargos', 'Encargos (INSS, FGTS, IRRF)', 'valor'),
        campo('obs', 'Observação', 'textoLongo')
      ],
      arquivos: [['resumo', 'Resumo da folha'], ['holerites', 'Holerites']]
    },
    funcionarios: {
      rotulo: 'Funcionário', plural: 'Quadro de funcionários',
      campos: [
        campo('nome', 'Nome', 'texto', OBR),
        campo('cargo', 'Cargo', 'texto'),
        campo('admissao', 'Admissão', 'data'),
        campo('situacao', 'Situação', 'opcao', opc([['ativo', 'Ativo'], ['ferias', 'Em férias'], ['afastado', 'Afastado'], ['desligado', 'Desligado']])),
        campo('feriasAte', 'Conceder férias até', 'data')
      ],
      arquivos: []
    },
    faturamento: {
      rotulo: 'Faturamento', plural: 'Faturamento',
      campos: [
        campo('competencia', 'Competência', 'mes', OBR),
        campo('valor', 'Faturamento do mês', 'valor', OBR),
        campo('obs', 'Observação', 'textoLongo')
      ],
      arquivos: []
    },
    demonstrativos: {
      rotulo: 'Demonstrativo', plural: 'Demonstrativos contábeis',
      campos: [
        campo('tipo', 'Tipo', 'opcao', opc([['balancete', 'Balancete'], ['dre', 'DRE'], ['balanco', 'Balanço patrimonial'], ['dfc', 'Fluxo de caixa'], ['dlpa', 'DLPA'], ['declaracao_faturamento', 'Declaração de faturamento'], ['outro', 'Outro']], true)),
        campo('periodo', 'Período', 'texto', OBR),
        campo('referencia', 'Data de referência', 'data'),
        campo('obs', 'Observação', 'textoLongo')
      ],
      arquivos: [['arquivo', 'Arquivo (PDF)']]
    },
    documentos: {
      rotulo: 'Documento', plural: 'Documentos da empresa',
      campos: [
        campo('categoria', 'Categoria', 'opcao', opc([['societario', 'Societário'], ['cadastro', 'Cadastro e inscrições'], ['licenca', 'Alvarás e licenças'], ['certificado', 'Certificado digital'], ['procuracao', 'Procurações'], ['contrato', 'Contratos'], ['outro', 'Outros']], true)),
        campo('nome', 'Documento', 'texto', OBR),
        campo('validade', 'Validade', 'data'),
        campo('obs', 'Observação', 'textoLongo')
      ],
      arquivos: [['arquivo', 'Arquivo']]
    },
    honorarios: {
      rotulo: 'Honorário', plural: 'Honorários',
      campos: [
        campo('competencia', 'Competência', 'mes', OBR),
        campo('valor', 'Valor', 'valor', OBR),
        campo('vencimento', 'Vencimento', 'data', OBR),
        campo('status', 'Situação', 'opcao', opc([['aberta', 'Em aberto'], ['paga', 'Pago']])),
        campo('linhaDigitavel', 'Linha digitável ou Pix copia e cola', 'texto')
      ],
      arquivos: [['boleto', 'Boleto'], ['recibo', 'Recibo']]
    },
    pendencias: {
      rotulo: 'Pendência', plural: 'Pendências',
      campos: [
        campo('titulo', 'O que o escritório precisa', 'texto', OBR),
        campo('descricao', 'Detalhes', 'textoLongo'),
        campo('prazo', 'Prazo', 'data'),
        campo('status', 'Situação', 'opcao', opc([['aberta', 'Aguardando o cliente'], ['respondida', 'Respondida pelo cliente'], ['resolvida', 'Resolvida']]))
      ],
      arquivos: []
    },
    envios: {
      rotulo: 'Envio', plural: 'Documentos enviados', cliente: true,
      campos: [
        campo('descricao', 'O que é este arquivo', 'texto', OBR),
        campo('categoria', 'Categoria', 'opcao', opc([['extrato', 'Extrato bancário'], ['nota', 'Nota fiscal'], ['recibo', 'Recibo ou comprovante'], ['folha', 'Folha e pessoal'], ['contrato', 'Contrato'], ['outro', 'Outro']])),
        campo('competencia', 'Competência', 'mes'),
        campo('status', 'Situação', 'opcao', opc([['recebido', 'Recebido'], ['conferido', 'Conferido pelo escritório']]))
      ],
      arquivos: [['arquivo', 'Arquivo']]
    },
    eventos: {
      rotulo: 'Compromisso', plural: 'Compromissos da agenda',
      campos: [
        campo('titulo', 'Compromisso', 'texto', OBR),
        campo('data', 'Data', 'data', OBR),
        campo('obs', 'Observação', 'textoLongo')
      ],
      arquivos: []
    },
    // Reforma tributária: apuração assistida da CBS, RAD e PUC.
    cbsApuracoes: {
      rotulo: 'Apuração da CBS', plural: 'Apuração assistida da CBS',
      campos: [
        campo('competencia', 'Período de apuração', 'mes', OBR),
        campo('situacao', 'Situação', 'opcao', opc([['aguardando', 'Aguardando a Receita apresentar'], ['apresentada', 'Apresentada pela Receita'], ['em_conferencia', 'Em conferência pelo escritório'], ['ajustada', 'Ajustada pelo escritório'], ['confirmada', 'Confirmada']], true)),
        campo('debitos', 'Débitos (vendas)', 'valor'),
        campo('creditosApropriados', 'Créditos apropriados', 'valor'),
        campo('creditosPendentes', 'Créditos ainda não apropriados', 'valor'),
        campo('ajustes', 'Ajustes', 'valor', { negativo: true }),
        campo('saldoPagar', 'Saldo a pagar', 'valor'),
        campo('limiteAjuste', 'Prazo para ajustar', 'data'),
        campo('obs', 'Observação do escritório', 'textoLongo')
      ],
      arquivos: [['arquivo', 'Demonstrativo da apuração']]
    },
    cbsRad: {
      rotulo: 'Recolhimento pelo adquirente', plural: 'RAD: recolhimento pelo adquirente',
      campos: [
        campo('papel', 'Sua empresa é', 'opcao', opc([['adquirente', 'Compradora (adquirente)'], ['fornecedor', 'Vendedora (fornecedor)']], true)),
        campo('contraparte', 'Fornecedor ou cliente', 'texto', OBR),
        campo('documento', 'Nota fiscal', 'texto', OBR),
        campo('emissao', 'Emissão', 'data'),
        campo('valorCbs', 'CBS da nota', 'valor', OBR),
        campo('valorRecolhido', 'Valor recolhido por RAD', 'valor'),
        campo('situacao', 'Situação', 'opcao', opc([['pendente', 'Crédito pendente'], ['darf_emitido', 'DARF de RAD emitido'], ['recolhido', 'Recolhido'], ['credito_apropriado', 'Crédito apropriado']], true)),
        campo('obs', 'Observação', 'textoLongo')
      ],
      arquivos: [['darf', 'DARF de RAD'], ['comprovante', 'Comprovante']]
    },
    cbsPuc: {
      rotulo: 'Pedido de utilização de crédito', plural: 'PUC: créditos de PIS e Cofins',
      campos: [
        campo('contribuicao', 'Contribuição', 'opcao', opc([['pis', 'PIS'], ['cofins', 'Cofins']], true)),
        campo('trimestre', 'Trimestre', 'texto', OBR),
        campo('situacao', 'Situação', 'opcao', opc([['em_preparo', 'Em preparo'], ['protocolado', 'Protocolado'], ['em_analise', 'Em análise pela Receita'], ['deferido', 'Deferido'], ['indeferido', 'Indeferido']], true)),
        campo('saldoInicial', 'Saldo credor no início', 'valor'),
        campo('valorPedido', 'Valor pedido', 'valor'),
        campo('valorUtilizado', 'Valor já usado na CBS', 'valor'),
        campo('protocoloEm', 'Protocolado em', 'data'),
        campo('obs', 'Observação', 'textoLongo')
      ],
      arquivos: [['arquivo', 'Recibo do pedido']]
    }
  };

  var CAMPOS_EMPRESA = [
    campo('razaoSocial', 'Razão social', 'texto', OBR),
    campo('nomeFantasia', 'Nome fantasia', 'texto'),
    campo('cnpj', 'CNPJ', 'texto'),
    campo('regime', 'Regime tributário', 'opcao', opc([['simples', 'Simples Nacional'], ['presumido', 'Lucro Presumido'], ['real', 'Lucro Real'], ['mei', 'MEI']])),
    campo('regimeCbs', 'IBS e CBS', 'opcao', opc([['regular', 'Regime regular'], ['simples', 'Dentro do Simples Nacional'], ['hibrido', 'Simples com IBS e CBS por fora']])),
    campo('inscricaoEstadual', 'Inscrição estadual', 'texto'),
    campo('inscricaoMunicipal', 'Inscrição municipal', 'texto'),
    campo('atividade', 'Atividade principal', 'texto'),
    campo('endereco', 'Endereço', 'texto'),
    campo('abertura', 'Data de abertura', 'data'),
    campo('socios', 'Sócios (um por linha)', 'textoLongo'),
    campo('limiteAnual', 'Limite anual de faturamento do regime', 'valor'),
    campo('responsavel', 'Responsável no escritório', 'texto')
  ];

  var TIPOS_SOLICITACAO = [
    ['duvida', 'Dúvida'], ['admissao', 'Admissão de funcionário'], ['rescisao', 'Rescisão ou férias'],
    ['declaracao', 'Declaração de faturamento'], ['certidao', 'Certidão'], ['alteracao', 'Alteração contratual'],
    ['guia', 'Guia ou parcelamento'], ['reforma', 'Reforma tributária (CBS, RAD, PUC)'], ['outro', 'Outro assunto']
  ];

  function Erro(codigo, mensagem) {
    var e = new Error(mensagem);
    e.codigo = codigo;
    return e;
  }

  // ---------- validação ----------

  function dataValida(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var d = new Date(s + 'T00:00:00Z');
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }

  function limparTexto(v, max) {
    var s = String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
    return s.length > max ? s.slice(0, max) : s;
  }

  function validarCampo(c, v) {
    switch (c.tipo) {
      case 'texto': return limparTexto(v, 300);
      case 'textoLongo': return limparTexto(v, 4000);
      case 'mes':
        if (typeof v !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) throw Erro('campo_invalido', 'Informe "' + c.rotulo + '" no formato mês e ano.');
        return v;
      case 'data':
        if (!dataValida(v)) throw Erro('campo_invalido', 'Informe uma data válida em "' + c.rotulo + '".');
        return v;
      case 'valor':
      case 'inteiro':
        if (typeof v !== 'number' || !isFinite(v) || Math.floor(v) !== v || Math.abs(v) > 1e13) throw Erro('campo_invalido', 'Informe um número válido em "' + c.rotulo + '".');
        if (v < 0 && !c.negativo) throw Erro('campo_invalido', '"' + c.rotulo + '" não pode ser negativo.');
        return v;
      case 'opcao':
        for (var i = 0; i < c.opcoes.length; i++) if (c.opcoes[i][0] === v) return v;
        throw Erro('campo_invalido', 'Escolha uma opção válida em "' + c.rotulo + '".');
    }
    throw Erro('campo_invalido', 'Campo desconhecido.');
  }

  /** Copia só os campos previstos, validados. Mantém o que já existia e não veio. */
  function limparRegistro(campos, entrada, existente) {
    var saida = {};
    entrada = entrada || {};
    campos.forEach(function (c) {
      var veio = Object.prototype.hasOwnProperty.call(entrada, c.nome);
      var v = veio ? entrada[c.nome] : (existente ? existente[c.nome] : undefined);
      var vazio = v === undefined || v === null || v === '';
      if (!vazio) v = validarCampo(c, v);
      if (v === '' || vazio) {
        if (c.obrigatorio) throw Erro('campo_obrigatorio', 'Preencha o campo "' + c.rotulo + '".');
        return;
      }
      saida[c.nome] = v;
    });
    return saida;
  }

  function normalizarEmail(e) {
    return String(e || '').trim().toLowerCase();
  }
  function emailValido(e) {
    return e.length <= 200 && /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(e);
  }

  function validarArquivo(arq) {
    if (!arq || typeof arq !== 'object') throw Erro('arquivo_invalido', 'Arquivo inválido.');
    var nome = limparTexto(arq.nome || '', 150).replace(/[\\/:*?"<>|]/g, '_');
    var ext = (nome.split('.').pop() || '').toLowerCase();
    if (!nome || nome.indexOf('.') < 0 || EXTENSOES.indexOf(ext) < 0) {
      throw Erro('arquivo_invalido', 'Tipo de arquivo não aceito. Envie PDF, imagem, planilha, XML, OFX ou ZIP.');
    }
    if (typeof arq.base64 !== 'string' || !arq.base64 || !/^[A-Za-z0-9+/=]+$/.test(arq.base64)) throw Erro('arquivo_invalido', 'Arquivo inválido.');
    if (arq.base64.length > LIMITES.arquivoBase64Max) throw Erro('arquivo_grande', 'O arquivo passa de 10 MB.');
    return { nome: nome, mime: limparTexto(arq.mime || 'application/octet-stream', 100), base64: arq.base64 };
  }

  // ---------- agenda (usada também pela tela) ----------

  function somarDias(iso, dias) {
    var d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
  }

  /** Junta em uma lista só tudo o que tem data: vencimentos, validades e prazos. */
  function montarAgenda(dados, hoje) {
    var itens = [];
    function add(data, tipo, titulo, colecao, id) {
      if (data) itens.push({ data: data, tipo: tipo, titulo: titulo, colecao: colecao, id: id, atrasado: data < hoje });
    }
    (dados.guias || []).forEach(function (g) {
      if (g.status !== 'paga') add(g.vencimento, 'guia', 'Vence ' + g.tributo, 'guias', g.id);
    });
    (dados.honorarios || []).forEach(function (h) {
      if (h.status !== 'paga') add(h.vencimento, 'honorario', 'Vence o honorário do escritório', 'honorarios', h.id);
    });
    (dados.certidoes || []).forEach(function (c) { add(c.validade, 'certidao', 'Validade da certidão ' + c.nome, 'certidoes', c.id); });
    (dados.documentos || []).forEach(function (d) { add(d.validade, 'documento', 'Validade: ' + d.nome, 'documentos', d.id); });
    (dados.pendencias || []).forEach(function (p) {
      if (p.status === 'aberta' || !p.status) add(p.prazo, 'pendencia', 'Prazo: ' + p.titulo, 'pendencias', p.id);
    });
    (dados.funcionarios || []).forEach(function (f) {
      if (f.situacao !== 'desligado') add(f.feriasAte, 'ferias', 'Limite para as férias de ' + f.nome, 'funcionarios', f.id);
    });
    (dados.cbsApuracoes || []).forEach(function (a) {
      if (a.situacao !== 'confirmada' && a.situacao !== 'ajustada') add(a.limiteAjuste, 'cbs', 'Prazo para ajustar a apuração da CBS', 'cbsApuracoes', a.id);
    });
    (dados.eventos || []).forEach(function (e) { add(e.data, 'evento', e.titulo, 'eventos', e.id); });
    itens.sort(function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : 0; });
    return itens;
  }

  // ---------- o serviço ----------

  function criar(amb) {
    var cfg = amb.config || {};

    function agoraIso() { return new Date(amb.agora()).toISOString(); }
    function hoje() { return new Date(amb.agora() - 3 * 3600 * 1000).toISOString().slice(0, 10); } // horário de Brasília
    function novoId() { return amb.aleatorio(8); }

    function lerUsuarios() { return amb.dados.ler('usuarios') || []; }
    function lerEmpresas() { return amb.dados.ler('empresas') || []; }
    function chaveEmpresa(id) { return 'empresa/' + id; }

    function buscarUsuario(email) {
      var lista = lerUsuarios();
      for (var i = 0; i < lista.length; i++) if (lista[i].email === email) return lista[i];
      // Primeiro acesso: enquanto não existe ninguém do escritório cadastrado,
      // o e-mail configurado na instalação entra como escritório.
      var haEscritorio = lista.some(function (u) { return u.perfil === 'escritorio' && u.ativo !== false; });
      if (!haEscritorio && cfg.adminInicial && normalizarEmail(cfg.adminInicial) === email) {
        return { email: email, nome: 'Escritório', perfil: 'escritorio', empresas: [], ativo: true };
      }
      return null;
    }

    function registrar(usuario, empresaId, acao, detalhe) {
      var reg = amb.dados.ler('registro') || [];
      reg.push({ em: agoraIso(), email: usuario ? usuario.email : '', perfil: usuario ? usuario.perfil : '', empresaId: empresaId || '', acao: acao, detalhe: detalhe || '' });
      if (reg.length > LIMITES.registroMax) reg = reg.slice(reg.length - LIMITES.registroMax);
      amb.dados.gravar('registro', reg);
    }

    function enviarEmail(para, assunto, corpo) {
      try { amb.email(para, assunto, corpo); } catch (e) { if (amb.log) amb.log('Falha ao enviar e-mail: ' + e.message); }
    }
    function avisarEscritorio(empresa, texto) {
      if (!cfg.emailEscritorio) return;
      enviarEmail(cfg.emailEscritorio, 'Portal: ' + nomeEmpresa(empresa), texto + '\n\nAbra o portal para ver os detalhes.');
    }
    function avisarClientes(empresaId, empresa, texto) {
      lerUsuarios().forEach(function (u) {
        if (u.perfil === 'cliente' && u.ativo !== false && (u.empresas || []).indexOf(empresaId) >= 0) {
          enviarEmail(u.email, 'Novidade no Portal Contabilidade Online', 'Olá' + (u.nome ? ', ' + u.nome : '') + '.\n\n' + texto + '\nEmpresa: ' + nomeEmpresa(empresa) + '\n\nEntre no portal para ver.' + (cfg.urlPortal ? '\n' + cfg.urlPortal : ''));
        }
      });
    }
    function nomeEmpresa(e) { return (e && (e.nomeFantasia || e.razaoSocial)) || 'Empresa'; }

    // ----- entrada -----

    function solicitarCodigo(p) {
      var email = normalizarEmail(p.email);
      if (!emailValido(email)) throw Erro('email_invalido', 'Informe um e-mail válido.');
      var chaveJanela = 'ped:' + email;
      var pedidos = amb.kv.obter(chaveJanela) || 0;
      if (pedidos >= LIMITES.pedidosCodigo) throw Erro('muitas_tentativas', 'Muitos pedidos de código. Aguarde 15 minutos e tente de novo.');
      amb.kv.definir(chaveJanela, pedidos + 1, LIMITES.janelaPedidos);
      var usuario = buscarUsuario(email);
      // A resposta é a mesma exista ou não o e-mail, para não revelar quem é cliente.
      if (usuario && usuario.ativo !== false) {
        var numero = parseInt(amb.aleatorio(6).slice(0, 12), 16) % 1000000;
        var codigo = ('000000' + numero).slice(-6);
        amb.kv.definir('cod:' + email, { h: amb.hash(codigo + '|' + email), tentativas: 0 }, LIMITES.codigoTtl);
        enviarEmail(email, 'Seu código de acesso ao Portal Contabilidade Online',
          'Seu código de acesso é ' + codigo + '.\n\nEle vale por 10 minutos e só pode ser usado uma vez.\nSe você não pediu este código, ignore este e-mail.');
      }
      return { enviado: true };
    }

    function entrar(p) {
      var email = normalizarEmail(p.email);
      var codigo = String(p.codigo || '').replace(/\D/g, '');
      var invalido = Erro('codigo_invalido', 'Código incorreto ou vencido. Confira o e-mail ou peça um novo código.');
      if (!emailValido(email)) throw invalido;
      if (amb.kv.obter('bloq:' + email)) throw Erro('bloqueado', 'Muitas tentativas erradas. Aguarde 15 minutos e peça um novo código.');
      var guardado = amb.kv.obter('cod:' + email);
      if (!guardado) throw invalido;
      if (guardado.h !== amb.hash(codigo + '|' + email)) {
        guardado.tentativas += 1;
        if (guardado.tentativas >= LIMITES.tentativas) {
          amb.kv.remover('cod:' + email);
          amb.kv.definir('bloq:' + email, 1, LIMITES.bloqueioTtl);
        } else {
          amb.kv.definir('cod:' + email, guardado, LIMITES.codigoTtl);
        }
        throw invalido;
      }
      amb.kv.remover('cod:' + email);
      var usuario = buscarUsuario(email);
      if (!usuario || usuario.ativo === false) throw invalido;
      // Grava o primeiro usuário do escritório na primeira entrada.
      var lista = lerUsuarios();
      if (!lista.some(function (u) { return u.email === email; })) {
        lista.push(usuario);
        amb.dados.gravar('usuarios', lista);
      }
      var token = amb.aleatorio(32);
      amb.kv.definir('ses:' + amb.hash(token), { email: email, criada: amb.agora() }, LIMITES.sessaoTtl);
      registrar(usuario, '', 'entrou');
      return { token: token, usuario: publicoUsuario(usuario) };
    }

    function publicoUsuario(u) { return { email: u.email, nome: u.nome || '', perfil: u.perfil }; }

    function autenticar(token) {
      if (typeof token !== 'string' || token.length < 20) throw Erro('sessao', 'Entre novamente para continuar.');
      var sessao = amb.kv.obter('ses:' + amb.hash(token));
      if (!sessao) throw Erro('sessao', 'Sua sessão terminou. Entre novamente.');
      var usuario = buscarUsuario(sessao.email);
      if (!usuario || usuario.ativo === false) throw Erro('sessao', 'Seu acesso foi encerrado. Fale com o escritório.');
      return usuario;
    }

    function exigirEscritorio(u) {
      if (u.perfil !== 'escritorio') throw Erro('sem_permissao', 'Só o escritório pode fazer isso.');
    }

    /** Confere o acesso e devolve os dados da empresa. É o único caminho até eles. */
    function abrirEmpresa(usuario, empresaId) {
      if (typeof empresaId !== 'string' || !/^[a-z0-9-]{1,60}$/.test(empresaId)) throw Erro('sem_permissao', 'Você não tem acesso a esta empresa.');
      var existe = lerEmpresas().some(function (e) { return e.id === empresaId; });
      var pode = usuario.perfil === 'escritorio' || (usuario.empresas || []).indexOf(empresaId) >= 0;
      if (!existe || !pode) throw Erro('sem_permissao', 'Você não tem acesso a esta empresa.');
      var dados = amb.dados.ler(chaveEmpresa(empresaId)) || {};
      if (!dados.empresa) dados.empresa = {};
      return dados;
    }
    function gravarEmpresa(empresaId, dados) { amb.dados.gravar(chaveEmpresa(empresaId), dados); }

    function acharItem(dados, colecao, id) {
      var lista = dados[colecao] || [];
      for (var i = 0; i < lista.length; i++) if (lista[i].id === id) return lista[i];
      throw Erro('nao_encontrado', 'Item não encontrado.');
    }

    function guardarArquivo(empresaId, pasta, arq) {
      var limpo = validarArquivo(arq);
      var id = amb.arquivos.salvar(empresaId, pasta, limpo.nome, limpo.mime, limpo.base64);
      return { id: id, nome: limpo.nome };
    }

    // ----- leitura -----

    function sessao(p, usuario) {
      var todas = lerEmpresas();
      var minhas = usuario.perfil === 'escritorio' ? todas : todas.filter(function (e) { return (usuario.empresas || []).indexOf(e.id) >= 0; });
      return { usuario: publicoUsuario(usuario), empresas: minhas, avisos: amb.dados.ler('avisos') || [] };
    }

    function painel(p, usuario) {
      var dados = abrirEmpresa(usuario, p.empresaId);
      var saida = { empresa: dados.empresa, solicitacoes: dados.solicitacoes || [] };
      Object.keys(COLECOES).forEach(function (c) { saida[c] = dados[c] || []; });
      return { empresaId: p.empresaId, hoje: hoje(), dados: saida };
    }

    /** Procura o arquivo dentro dos dados da empresa. Só entrega o que está referenciado ali. */
    function localizarArquivo(dados, arquivoId) {
      var achado = null;
      Object.keys(COLECOES).forEach(function (c) {
        (dados[c] || []).forEach(function (item) {
          var arqs = item.arquivos || {};
          Object.keys(arqs).forEach(function (k) {
            if (arqs[k] && arqs[k].id === arquivoId) achado = { colecao: c, item: item, campo: k, nome: arqs[k].nome };
          });
        });
      });
      return achado;
    }

    function arquivo(p, usuario) {
      var dados = abrirEmpresa(usuario, p.empresaId);
      var ref = typeof p.arquivoId === 'string' ? localizarArquivo(dados, p.arquivoId) : null;
      if (!ref) throw Erro('nao_encontrado', 'Arquivo não encontrado.');
      var conteudo = amb.arquivos.ler(p.arquivoId);
      if (usuario.perfil === 'cliente') {
        if (!ref.item.vistoEm) {
          ref.item.vistoEm = agoraIso();
          ref.item.vistoPor = usuario.email;
          gravarEmpresa(p.empresaId, dados);
        }
        registrar(usuario, p.empresaId, 'baixou arquivo', COLECOES[ref.colecao].rotulo + ': ' + ref.nome);
      }
      return { nome: ref.nome, mime: conteudo.mime, base64: conteudo.base64 };
    }

    // ----- ações do cliente (e do escritório, quando faz sentido) -----

    function informarPagamento(p, usuario) {
      var dados = abrirEmpresa(usuario, p.empresaId);
      var colecao = p.colecao === 'honorarios' ? 'honorarios' : 'guias';
      var item = acharItem(dados, colecao, p.id);
      item.status = 'paga';
      item.pagaEm = dataValida(p.pagaEm) ? p.pagaEm : hoje();
      item.pagamentoInformadoPor = usuario.email;
      if (p.arquivo) {
        item.arquivos = item.arquivos || {};
        item.arquivos[colecao === 'guias' ? 'comprovante' : 'recibo'] = guardarArquivo(p.empresaId, colecao, p.arquivo);
      }
      gravarEmpresa(p.empresaId, dados);
      registrar(usuario, p.empresaId, 'informou pagamento', (item.tributo || 'Honorário') + ' ' + item.competencia);
      if (usuario.perfil === 'cliente') avisarEscritorio(dados.empresa, 'O cliente informou o pagamento de ' + (item.tributo || 'honorário') + ' ' + item.competencia + '.');
      return { item: item };
    }

    function enviarDocumento(p, usuario) {
      var dados = abrirEmpresa(usuario, p.empresaId);
      if (!p.arquivo) throw Erro('campo_obrigatorio', 'Escolha o arquivo para enviar.');
      var item = limparRegistro(COLECOES.envios.campos, p.item, null);
      item.id = novoId();
      item.status = 'recebido';
      item.em = agoraIso();
      item.enviadoPor = usuario.email;
      item.arquivos = { arquivo: guardarArquivo(p.empresaId, 'envios', p.arquivo) };
      dados.envios = dados.envios || [];
      dados.envios.push(item);
      gravarEmpresa(p.empresaId, dados);
      registrar(usuario, p.empresaId, 'enviou documento', item.descricao);
      if (usuario.perfil === 'cliente') avisarEscritorio(dados.empresa, 'O cliente enviou um documento: ' + item.descricao + '.');
      return { item: item };
    }

    function responderPendencia(p, usuario) {
      var dados = abrirEmpresa(usuario, p.empresaId);
      var item = acharItem(dados, 'pendencias', p.id);
      var texto = limparTexto(p.resposta || '', 4000);
      if (!texto && !p.arquivo) throw Erro('campo_obrigatorio', 'Escreva uma resposta ou anexe um arquivo.');
      item.resposta = texto;
      item.respondidaEm = agoraIso();
      item.respondidaPor = usuario.email;
      item.status = 'respondida';
      if (p.arquivo) {
        item.arquivos = item.arquivos || {};
        item.arquivos.resposta = guardarArquivo(p.empresaId, 'pendencias', p.arquivo);
      }
      gravarEmpresa(p.empresaId, dados);
      registrar(usuario, p.empresaId, 'respondeu pendência', item.titulo);
      if (usuario.perfil === 'cliente') avisarEscritorio(dados.empresa, 'O cliente respondeu a pendência: ' + item.titulo + '.');
      return { item: item };
    }

    function tipoSolicitacaoValido(t) { return TIPOS_SOLICITACAO.some(function (x) { return x[0] === t; }); }

    function abrirSolicitacao(p, usuario) {
      var dados = abrirEmpresa(usuario, p.empresaId);
      var assunto = limparTexto(p.assunto || '', 200);
      var texto = limparTexto(p.texto || '', 4000);
      if (!assunto) throw Erro('campo_obrigatorio', 'Escreva o assunto.');
      if (!texto) throw Erro('campo_obrigatorio', 'Escreva a mensagem.');
      var item = {
        id: novoId(), tipo: tipoSolicitacaoValido(p.tipo) ? p.tipo : 'outro', assunto: assunto, status: 'aberta',
        abertaEm: agoraIso(), abertaPor: usuario.email,
        mensagens: [{ em: agoraIso(), email: usuario.email, nome: usuario.nome || '', perfil: usuario.perfil, texto: texto }]
      };
      dados.solicitacoes = dados.solicitacoes || [];
      dados.solicitacoes.push(item);
      gravarEmpresa(p.empresaId, dados);
      registrar(usuario, p.empresaId, 'abriu solicitação', assunto);
      if (usuario.perfil === 'cliente') avisarEscritorio(dados.empresa, 'Nova solicitação do cliente: ' + assunto + '.');
      else avisarClientes(p.empresaId, dados.empresa, 'O escritório abriu uma conversa com você: ' + assunto + '.');
      return { item: item };
    }

    function responderSolicitacao(p, usuario) {
      var dados = abrirEmpresa(usuario, p.empresaId);
      var item = acharItem(dados, 'solicitacoes', p.id);
      var texto = limparTexto(p.texto || '', 4000);
      if (!texto) throw Erro('campo_obrigatorio', 'Escreva a mensagem.');
      item.mensagens.push({ em: agoraIso(), email: usuario.email, nome: usuario.nome || '', perfil: usuario.perfil, texto: texto });
      if (usuario.perfil === 'escritorio') {
        if (['aberta', 'em_andamento', 'concluida'].indexOf(p.status) >= 0) item.status = p.status;
        else if (item.status === 'aberta') item.status = 'em_andamento';
        avisarClientes(p.empresaId, dados.empresa, 'O escritório respondeu a sua solicitação: ' + item.assunto + '.');
      } else {
        if (item.status === 'concluida') item.status = 'aberta';
        avisarEscritorio(dados.empresa, 'O cliente respondeu na solicitação: ' + item.assunto + '.');
      }
      gravarEmpresa(p.empresaId, dados);
      registrar(usuario, p.empresaId, 'respondeu solicitação', item.assunto);
      return { item: item };
    }

    // ----- ações do escritório -----

    function salvarItem(p, usuario) {
      exigirEscritorio(usuario);
      var def = Object.prototype.hasOwnProperty.call(COLECOES, p.colecao) ? COLECOES[p.colecao] : null;
      if (!def) throw Erro('campo_invalido', 'Área desconhecida.');
      var dados = abrirEmpresa(usuario, p.empresaId);
      var entrada = p.item || {};
      var lista = dados[p.colecao] = dados[p.colecao] || [];
      var existente = entrada.id ? acharItem(dados, p.colecao, entrada.id) : null;
      var limpo = limparRegistro(def.campos, entrada, existente);
      var item = existente || { id: novoId(), criadoEm: agoraIso(), criadoPor: usuario.email };
      def.campos.forEach(function (c) {
        if (Object.prototype.hasOwnProperty.call(limpo, c.nome)) item[c.nome] = limpo[c.nome];
        else delete item[c.nome];
      });
      var anexos = p.arquivos || {};
      def.arquivos.forEach(function (a) {
        if (anexos[a[0]]) {
          item.arquivos = item.arquivos || {};
          item.arquivos[a[0]] = guardarArquivo(p.empresaId, p.colecao, anexos[a[0]]);
          delete item.vistoEm; // arquivo novo: o cliente ainda não viu
          delete item.vistoPor;
        }
      });
      if (!existente) lista.push(item);
      gravarEmpresa(p.empresaId, dados);
      registrar(usuario, p.empresaId, existente ? 'alterou' : 'publicou', def.rotulo);
      if (p.avisar) avisarClientes(p.empresaId, dados.empresa, 'O escritório publicou no portal: ' + def.rotulo.toLowerCase() + '.');
      return { item: item };
    }

    function excluirItem(p, usuario) {
      exigirEscritorio(usuario);
      if (!Object.prototype.hasOwnProperty.call(COLECOES, p.colecao) && p.colecao !== 'solicitacoes') throw Erro('campo_invalido', 'Área desconhecida.');
      var dados = abrirEmpresa(usuario, p.empresaId);
      var item = acharItem(dados, p.colecao, p.id);
      dados[p.colecao] = dados[p.colecao].filter(function (x) { return x !== item; });
      gravarEmpresa(p.empresaId, dados);
      registrar(usuario, p.empresaId, 'excluiu', (COLECOES[p.colecao] || { rotulo: 'Solicitação' }).rotulo);
      return { excluido: true };
    }

    function salvarEmpresa(p, usuario) {
      exigirEscritorio(usuario);
      var entrada = p.empresa || {};
      var indice = lerEmpresas();
      var id = entrada.id;
      var dados;
      if (id) {
        dados = abrirEmpresa(usuario, id);
      } else {
        id = 'e' + amb.aleatorio(6);
        dados = { empresa: {} };
      }
      var limpo = limparRegistro(CAMPOS_EMPRESA, entrada, dados.empresa);
      dados.empresa = limpo;
      var resumo = { id: id, nome: nomeEmpresa(limpo), cnpj: limpo.cnpj || '' };
      var pos = -1;
      indice.forEach(function (e, i) { if (e.id === id) pos = i; });
      if (pos >= 0) indice[pos] = resumo; else indice.push(resumo);
      amb.dados.gravar('empresas', indice);
      gravarEmpresa(id, dados);
      registrar(usuario, id, pos >= 0 ? 'alterou cadastro' : 'cadastrou empresa', resumo.nome);
      return { empresa: resumo };
    }

    function listarUsuarios(p, usuario) {
      exigirEscritorio(usuario);
      return { usuarios: lerUsuarios() };
    }

    function salvarUsuario(p, usuario) {
      exigirEscritorio(usuario);
      var e = p.usuario || {};
      var email = normalizarEmail(e.email);
      if (!emailValido(email)) throw Erro('email_invalido', 'Informe um e-mail válido.');
      var perfil = e.perfil === 'escritorio' ? 'escritorio' : 'cliente';
      var ids = lerEmpresas().map(function (x) { return x.id; });
      var empresas = (Array.isArray(e.empresas) ? e.empresas : []).filter(function (id) { return ids.indexOf(id) >= 0; });
      if (perfil === 'cliente' && !empresas.length) throw Erro('campo_obrigatorio', 'Escolha ao menos uma empresa para este acesso.');
      if (email === usuario.email && (perfil !== 'escritorio' || e.ativo === false)) throw Erro('sem_permissao', 'Você não pode retirar o seu próprio acesso de escritório.');
      var novo = { email: email, nome: limparTexto(e.nome || '', 120), perfil: perfil, empresas: perfil === 'escritorio' ? [] : empresas, ativo: e.ativo !== false };
      var lista = lerUsuarios().filter(function (u) { return u.email !== email; });
      lista.push(novo);
      amb.dados.gravar('usuarios', lista);
      registrar(usuario, '', 'salvou acesso', email + ' (' + perfil + ')');
      return { usuario: novo };
    }

    function excluirUsuario(p, usuario) {
      exigirEscritorio(usuario);
      var email = normalizarEmail(p.email);
      if (email === usuario.email) throw Erro('sem_permissao', 'Você não pode excluir o seu próprio acesso.');
      amb.dados.gravar('usuarios', lerUsuarios().filter(function (u) { return u.email !== email; }));
      registrar(usuario, '', 'excluiu acesso', email);
      return { excluido: true };
    }

    function salvarAviso(p, usuario) {
      exigirEscritorio(usuario);
      var titulo = limparTexto((p.aviso || {}).titulo || '', 150);
      var texto = limparTexto((p.aviso || {}).texto || '', 2000);
      if (!titulo) throw Erro('campo_obrigatorio', 'Escreva o título do aviso.');
      var avisos = amb.dados.ler('avisos') || [];
      avisos.unshift({ id: novoId(), titulo: titulo, texto: texto, em: agoraIso() });
      amb.dados.gravar('avisos', avisos.slice(0, 20));
      return { avisos: avisos.slice(0, 20) };
    }

    function excluirAviso(p, usuario) {
      exigirEscritorio(usuario);
      var avisos = (amb.dados.ler('avisos') || []).filter(function (a) { return a.id !== p.id; });
      amb.dados.gravar('avisos', avisos);
      return { avisos: avisos };
    }

    function lerRegistro(p, usuario) {
      exigirEscritorio(usuario);
      var reg = amb.dados.ler('registro') || [];
      if (p.empresaId) reg = reg.filter(function (r) { return r.empresaId === p.empresaId; });
      return { registro: reg.slice(-300).reverse() };
    }

    function sair(p) {
      if (typeof p.token === 'string') amb.kv.remover('ses:' + amb.hash(p.token));
      return { saiu: true };
    }

    // nome da ação -> [função, exige sessão, grava dados]
    var ACOES = {
      solicitarCodigo: [solicitarCodigo, false, true],
      entrar: [entrar, false, true],
      sair: [sair, false, true],
      sessao: [sessao, true, false],
      painel: [painel, true, false],
      arquivo: [arquivo, true, true],
      informarPagamento: [informarPagamento, true, true],
      enviarDocumento: [enviarDocumento, true, true],
      responderPendencia: [responderPendencia, true, true],
      abrirSolicitacao: [abrirSolicitacao, true, true],
      responderSolicitacao: [responderSolicitacao, true, true],
      salvarItem: [salvarItem, true, true],
      excluirItem: [excluirItem, true, true],
      salvarEmpresa: [salvarEmpresa, true, true],
      listarUsuarios: [listarUsuarios, true, false],
      salvarUsuario: [salvarUsuario, true, true],
      excluirUsuario: [excluirUsuario, true, true],
      salvarAviso: [salvarAviso, true, true],
      excluirAviso: [excluirAviso, true, true],
      registro: [lerRegistro, true, false]
    };

    function executar(req) {
      try {
        if (!req || typeof req !== 'object') throw Erro('requisicao', 'Requisição inválida.');
        var def = Object.prototype.hasOwnProperty.call(ACOES, req.acao) ? ACOES[req.acao] : null;
        if (!def) throw Erro('requisicao', 'Ação desconhecida.');
        var rodar = function () {
          var usuario = def[1] ? autenticar(req.token) : null;
          return def[0](req, usuario);
        };
        var dados = def[2] ? amb.trava(rodar) : rodar();
        return { ok: true, dados: dados };
      } catch (e) {
        if (e && e.codigo) return { ok: false, erro: { codigo: e.codigo, mensagem: e.message } };
        if (amb.log) amb.log('Erro interno: ' + (e && e.stack ? e.stack : e));
        return { ok: false, erro: { codigo: 'interno', mensagem: 'Não foi possível concluir. Tente de novo em instantes.' } };
      }
    }

    return { executar: executar };
  }

  return {
    criar: criar,
    COLECOES: COLECOES,
    CAMPOS_EMPRESA: CAMPOS_EMPRESA,
    TIPOS_SOLICITACAO: TIPOS_SOLICITACAO,
    LIMITES: LIMITES,
    EXTENSOES: EXTENSOES,
    montarAgenda: montarAgenda,
    somarDias: somarDias
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PortalNucleo;
