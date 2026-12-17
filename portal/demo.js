/**
 * Modo demonstração do portal.
 *
 * Roda o mesmo núcleo do servidor (apps-script/Nucleo.js) dentro do navegador,
 * com um ambiente em memória e empresas fictícias. Nada sai do navegador de
 * quem está vendo. Todos os nomes, CNPJs e valores abaixo são inventados.
 */
var PortalDemo = (function () {
  'use strict';
  // Com o servidor configurado, a demonstração não é carregada.
  if (window.PORTAL_CONFIG && window.PORTAL_CONFIG.apiUrl) return null;
  var CHAVE = 'portal.demo.v1';
  var estado = { dados: {}, kv: {} };
  var enviados = {};      // arquivos enviados nesta visita
  var ultimoCodigo = {};  // código "enviado por e-mail" a cada endereço

  function salvarEstado() {
    try { sessionStorage.setItem(CHAVE, JSON.stringify(estado)); } catch (e) { /* sem armazenamento: segue em memória */ }
  }
  function carregarEstado() {
    try {
      var bruto = sessionStorage.getItem(CHAVE);
      if (bruto) { estado = JSON.parse(bruto); return true; }
    } catch (e) { /* ignora */ }
    return false;
  }

  function hashSimples(s) { // suficiente para a demonstração; o servidor usa SHA-256
    var h1 = 0x811c9dc5, h2 = 0x1b873593;
    for (var i = 0; i < s.length; i++) {
      h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619);
      h2 = Math.imul(h2 + s.charCodeAt(i), 2246822519) ^ (h2 >>> 13);
    }
    return ('00000000' + (h1 >>> 0).toString(16)).slice(-8) + ('00000000' + (h2 >>> 0).toString(16)).slice(-8);
  }

  /** Gera um PDF mínimo de uma página, só para o botão Visualizar ter o que mostrar. */
  function pdfDemo(titulo) {
    var limpo = String(titulo).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7E]/g, '').replace(/[()\\]/g, '');
    var fluxo = 'BT /F1 20 Tf 60 760 Td (' + limpo + ') Tj ET\n' +
      'BT /F1 12 Tf 60 730 Td (Documento de demonstracao. Dados ficticios.) Tj ET\n' +
      'BT /F1 12 Tf 60 710 Td (No portal real, aqui abre o arquivo publicado pelo escritorio.) Tj ET';
    var objetos = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      '<< /Length ' + fluxo.length + ' >>\nstream\n' + fluxo + '\nendstream',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
    ];
    var pdf = '%PDF-1.4\n';
    var posicoes = [];
    objetos.forEach(function (o, i) {
      posicoes.push(pdf.length);
      pdf += (i + 1) + ' 0 obj\n' + o + '\nendobj\n';
    });
    var inicioXref = pdf.length;
    pdf += 'xref\n0 ' + (objetos.length + 1) + '\n0000000000 65535 f \n';
    posicoes.forEach(function (p) { pdf += ('0000000000' + p).slice(-10) + ' 00000 n \n'; });
    pdf += 'trailer\n<< /Size ' + (objetos.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + inicioXref + '\n%%EOF';
    return btoa(pdf);
  }

  var amb = {
    config: { adminInicial: 'escritorio@demo.exemplo' },
    agora: function () { return Date.now(); },
    aleatorio: function (bytes) {
      var a = new Uint8Array(bytes);
      crypto.getRandomValues(a);
      return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    },
    hash: hashSimples,
    trava: function (fn) { var r = fn(); salvarEstado(); return r; },
    log: function (m) { console.error(m); },
    email: function (para, assunto, corpo) {
      var m = /código de acesso é (\d{6})/.exec(corpo);
      if (m) ultimoCodigo[para] = m[1];
    },
    dados: {
      ler: function (k) { return Object.prototype.hasOwnProperty.call(estado.dados, k) ? JSON.parse(estado.dados[k]) : null; },
      gravar: function (k, v) { estado.dados[k] = JSON.stringify(v); }
    },
    kv: {
      obter: function (k) {
        var e = estado.kv[k];
        if (!e) return null;
        if (e.expira < Date.now()) { delete estado.kv[k]; return null; }
        return e.valor;
      },
      definir: function (k, v, ttl) { estado.kv[k] = { valor: v, expira: Date.now() + ttl * 1000 }; },
      remover: function (k) { delete estado.kv[k]; }
    },
    arquivos: {
      salvar: function (empresaId, pasta, nome, mime, base64) {
        var id = 'env-' + amb.aleatorio(6);
        enviados[id] = { mime: mime, base64: base64 };
        return id;
      },
      ler: function (id) {
        if (enviados[id]) return enviados[id];
        return { mime: 'application/pdf', base64: pdfDemo(nomesDemo[id] || 'Arquivo de demonstração') };
      }
    }
  };

  var nomesDemo = {};

  // ---------- dados fictícios, sempre em torno da data de hoje ----------

  function semear() {
    var hoje = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
    var dia = function (n) { return PortalNucleo.somarDias(hoje, n); };
    var mes = function (n) { // n meses atrás
      var d = new Date(hoje.slice(0, 7) + '-01T00:00:00Z');
      d.setUTCMonth(d.getUTCMonth() - n);
      return d.toISOString().slice(0, 7);
    };
    var contador = 0;
    var id = function () { contador += 1; return 'd' + contador; };
    var arq = function (nome) { var i = 'demo-' + id(); nomesDemo[i] = nome; return { id: i, nome: nome }; };
    var venc20 = function (comp) { // dia 20 do mês seguinte à competência
      var d = new Date(comp + '-01T00:00:00Z');
      d.setUTCMonth(d.getUTCMonth() + 1);
      return d.toISOString().slice(0, 7) + '-20';
    };
    var nomeMes = function (comp) {
      return ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][Number(comp.slice(5)) - 1];
    };

    function guiasDe(tributos, valores) {
      var lista = [];
      for (var m = 1; m <= 4; m++) {
        tributos.forEach(function (t, i) {
          var aberta = m === 1;
          var g = {
            id: id(), tributo: t, competencia: mes(m), valor: Math.round(valores[i] * (1 + (m % 3) * 0.04)),
            vencimento: aberta ? dia(6 + i * 2) : venc20(mes(m)), status: aberta ? 'aberta' : 'paga',
            arquivos: { guia: arq(t.replace(/[^\w]+/g, '-') + '-' + mes(m) + '.pdf') }, criadoEm: dia(aberta ? -2 : -30 * m) + 'T12:00:00.000Z'
          };
          if (aberta) g.linhaDigitavel = '85890000012 3 45670328261 2 22007202612 5 12345678901 0';
          else { g.pagaEm = venc20(mes(m)); g.vistoEm = g.pagaEm + 'T13:00:00.000Z'; g.arquivos.comprovante = arq('comprovante-' + mes(m) + '.pdf'); }
          lista.push(g);
        });
      }
      return lista;
    }
    function faturamentoDe(base) {
      var lista = [];
      for (var m = 13; m >= 1; m--) lista.push({ id: id(), competencia: mes(m), valor: Math.round(base * (0.82 + ((m * 37) % 29) / 80)) });
      return lista;
    }
    function folhaDe(n, bruto) {
      var lista = [];
      for (var m = 1; m <= 3; m++) {
        lista.push({ id: id(), competencia: mes(m), tipo: 'mensal', funcionarios: n, bruto: bruto, liquido: Math.round(bruto * 0.86), encargos: Math.round(bruto * 0.36), arquivos: { resumo: arq('resumo-folha-' + mes(m) + '.pdf'), holerites: arq('holerites-' + mes(m) + '.pdf') }, criadoEm: dia(-30 * m + 20) + 'T12:00:00.000Z', vistoEm: m > 1 ? dia(-5) + 'T12:00:00.000Z' : undefined });
        lista.push({ id: id(), competencia: mes(m), tipo: 'pro_labore', funcionarios: 2, bruto: 800000, liquido: 712000, encargos: 88000, arquivos: { resumo: arq('pro-labore-' + mes(m) + '.pdf') }, criadoEm: dia(-30 * m + 20) + 'T12:00:00.000Z', vistoEm: dia(-5) + 'T12:00:00.000Z' });
      }
      return lista;
    }
    function certidoesDe(prazos) {
      var nomes = ['Federal (Receita e PGFN)', 'FGTS (CRF)', 'Trabalhista (CNDT)', 'Estadual (SEFAZ)', 'Municipal'];
      return nomes.map(function (n, i) {
        return { id: id(), nome: n, situacao: i === 4 ? 'positiva_negativa' : 'negativa', emissao: dia(prazos[i] - 180), validade: dia(prazos[i]), arquivos: { arquivo: arq('certidao-' + (i + 1) + '.pdf') }, criadoEm: dia(-20) + 'T12:00:00.000Z', vistoEm: dia(-10) + 'T12:00:00.000Z' };
      });
    }

    var aurora = {
      empresa: {
        razaoSocial: 'Padaria Aurora Ltda', nomeFantasia: 'Padaria Aurora', cnpj: '00.000.001/0001-00', regime: 'simples', regimeCbs: 'simples',
        inscricaoEstadual: '00.000.001-0', inscricaoMunicipal: '000001', atividade: 'Padaria e confeitaria com predominância de revenda',
        endereco: 'Rua das Flores, 100, Centro, Cidade Exemplo, GO', abertura: '2015-03-10',
        socios: 'Marina Exemplo, 60%\nPaulo Exemplo, 40%', limiteAnual: 480000000, responsavel: 'Equipe fiscal'
      },
      guias: guiasDe(['DAS (Simples Nacional)', 'FGTS Digital', 'DARF previdenciário (INSS)'], [412350, 96480, 168920]),
      certidoes: certidoesDe([118, 9, 150, 41, 24]),
      folha: folhaDe(6, 1425000),
      funcionarios: [
        { id: id(), nome: 'Carla Demonstração', cargo: 'Atendente', admissao: '2021-04-05', situacao: 'ativo', feriasAte: dia(70) },
        { id: id(), nome: 'Diego Demonstração', cargo: 'Padeiro', admissao: '2019-08-12', situacao: 'ferias', feriasAte: dia(240) },
        { id: id(), nome: 'Elaine Demonstração', cargo: 'Confeiteira', admissao: '2022-01-17', situacao: 'ativo', feriasAte: dia(25) },
        { id: id(), nome: 'Fábio Demonstração', cargo: 'Auxiliar de padaria', admissao: '2023-06-01', situacao: 'ativo', feriasAte: dia(160) },
        { id: id(), nome: 'Gisele Demonstração', cargo: 'Caixa', admissao: '2020-10-20', situacao: 'ativo', feriasAte: dia(300) },
        { id: id(), nome: 'Hugo Demonstração', cargo: 'Entregador', admissao: '2024-02-14', situacao: 'afastado' }
      ],
      faturamento: faturamentoDe(9800000),
      demonstrativos: [
        { id: id(), tipo: 'balancete', periodo: 'Janeiro a ' + nomeMes(mes(1)) + ' de ' + mes(1).slice(0, 4), referencia: dia(-12), arquivos: { arquivo: arq('balancete.pdf') }, criadoEm: dia(-3) + 'T12:00:00.000Z' },
        { id: id(), tipo: 'dre', periodo: 'Janeiro a ' + nomeMes(mes(1)) + ' de ' + mes(1).slice(0, 4), referencia: dia(-12), arquivos: { arquivo: arq('dre.pdf') }, criadoEm: dia(-3) + 'T12:00:00.000Z' },
        { id: id(), tipo: 'balanco', periodo: 'Exercício de ' + (Number(hoje.slice(0, 4)) - 1), referencia: (Number(hoje.slice(0, 4)) - 1) + '-12-31', arquivos: { arquivo: arq('balanco.pdf') }, criadoEm: dia(-200) + 'T12:00:00.000Z', vistoEm: dia(-190) + 'T12:00:00.000Z' },
        { id: id(), tipo: 'declaracao_faturamento', periodo: 'Últimos 12 meses até ' + nomeMes(mes(2)), referencia: dia(-40), arquivos: { arquivo: arq('declaracao-faturamento.pdf') }, criadoEm: dia(-40) + 'T12:00:00.000Z', vistoEm: dia(-39) + 'T12:00:00.000Z' }
      ],
      documentos: [
        { id: id(), categoria: 'societario', nome: 'Contrato social consolidado', arquivos: { arquivo: arq('contrato-social.pdf') } },
        { id: id(), categoria: 'societario', nome: '3ª alteração contratual', arquivos: { arquivo: arq('alteracao-3.pdf') } },
        { id: id(), categoria: 'cadastro', nome: 'Cartão CNPJ', arquivos: { arquivo: arq('cartao-cnpj.pdf') } },
        { id: id(), categoria: 'cadastro', nome: 'Inscrição estadual', arquivos: { arquivo: arq('inscricao-estadual.pdf') } },
        { id: id(), categoria: 'licenca', nome: 'Alvará de funcionamento', validade: dia(58), arquivos: { arquivo: arq('alvara.pdf') } },
        { id: id(), categoria: 'licenca', nome: 'Licença sanitária', validade: dia(132), arquivos: { arquivo: arq('licenca-sanitaria.pdf') } },
        { id: id(), categoria: 'certificado', nome: 'Certificado digital e-CNPJ A1', validade: dia(19), obs: 'A renovação precisa ser feita antes do vencimento para não parar a emissão de notas.' },
        { id: id(), categoria: 'procuracao', nome: 'Procuração eletrônica no e-CAC para o escritório', validade: dia(400) }
      ],
      honorarios: [
        { id: id(), competencia: mes(0), valor: 95000, vencimento: dia(8), status: 'aberta', linhaDigitavel: '00190000090123456789012345678901234567890000095000', arquivos: { boleto: arq('boleto-honorarios.pdf') } },
        { id: id(), competencia: mes(1), valor: 95000, vencimento: dia(-22), status: 'paga', pagaEm: dia(-23), arquivos: { recibo: arq('recibo-honorarios.pdf') } },
        { id: id(), competencia: mes(2), valor: 95000, vencimento: dia(-52), status: 'paga', pagaEm: dia(-52), arquivos: { recibo: arq('recibo-honorarios.pdf') } }
      ],
      pendencias: [
        { id: id(), titulo: 'Enviar o extrato bancário de ' + nomeMes(mes(1)), descricao: 'Extrato completo da conta corrente, em PDF ou OFX, para fechar a contabilidade do mês.', prazo: dia(3), status: 'aberta' },
        { id: id(), titulo: 'Notas de compra de farinha sem XML', descricao: 'Faltam os XML de duas notas de compra. Peça ao fornecedor e envie por aqui.', prazo: dia(-2), status: 'aberta' },
        { id: id(), titulo: 'Confirmar a data das férias da Elaine', prazo: dia(-15), status: 'resolvida', resposta: 'Férias a partir do dia 5 do mês que vem.', respondidaEm: dia(-17) + 'T14:00:00.000Z' }
      ],
      envios: [
        { id: id(), descricao: 'Extrato bancário de ' + nomeMes(mes(2)), categoria: 'extrato', competencia: mes(2), status: 'conferido', em: dia(-33) + 'T10:20:00.000Z', enviadoPor: 'cliente@demo.exemplo', arquivos: { arquivo: arq('extrato.pdf') } },
        { id: id(), descricao: 'Recibos de aluguel', categoria: 'recibo', competencia: mes(1), status: 'recebido', em: dia(-4) + 'T16:45:00.000Z', enviadoPor: 'cliente@demo.exemplo', arquivos: { arquivo: arq('recibos-aluguel.pdf') } }
      ],
      solicitacoes: [
        {
          id: id(), tipo: 'admissao', assunto: 'Admitir uma atendente para o turno da tarde', status: 'em_andamento', abertaEm: dia(-3) + 'T09:10:00.000Z', abertaPor: 'cliente@demo.exemplo',
          mensagens: [
            { em: dia(-3) + 'T09:10:00.000Z', email: 'cliente@demo.exemplo', nome: 'Marina', perfil: 'cliente', texto: 'Bom dia. Quero admitir uma atendente a partir do dia 2 do mês que vem. O que preciso enviar?' },
            { em: dia(-3) + 'T11:30:00.000Z', email: 'escritorio@demo.exemplo', nome: 'Equipe de pessoal', perfil: 'escritorio', texto: 'Bom dia, Marina. Envie RG, CPF, comprovante de endereço e a carteira de trabalho digital. Assim que chegar, fazemos o registro antes do primeiro dia de trabalho.' }
          ]
        },
        {
          id: id(), tipo: 'declaracao', assunto: 'Declaração de faturamento para o banco', status: 'concluida', abertaEm: dia(-42) + 'T15:00:00.000Z', abertaPor: 'cliente@demo.exemplo',
          mensagens: [
            { em: dia(-42) + 'T15:00:00.000Z', email: 'cliente@demo.exemplo', nome: 'Marina', perfil: 'cliente', texto: 'Preciso da declaração dos últimos 12 meses para renovar o limite no banco.' },
            { em: dia(-40) + 'T10:00:00.000Z', email: 'escritorio@demo.exemplo', nome: 'Equipe contábil', perfil: 'escritorio', texto: 'Pronto. A declaração assinada está na área Contábil.' }
          ]
        }
      ],
      eventos: [{ id: id(), titulo: 'Reunião de fechamento do ano com o escritório', data: dia(12) }],
      cbsApuracoes: [], cbsRad: [], cbsPuc: []
    };

    var fimDoMes = (function () {
      var d = new Date(hoje.slice(0, 7) + '-01T00:00:00Z');
      d.setUTCMonth(d.getUTCMonth() + 1);
      d.setUTCDate(0);
      return d.toISOString().slice(0, 10);
    })();

    var serra = {
      empresa: {
        razaoSocial: 'Transportes Serra Azul Ltda', nomeFantasia: 'Serra Azul Transportes', cnpj: '00.000.002/0001-00', regime: 'presumido', regimeCbs: 'regular',
        inscricaoEstadual: '00.000.002-0', atividade: 'Transporte rodoviário de carga', endereco: 'Rodovia Exemplo, km 12, Cidade Exemplo, GO',
        abertura: '2009-09-01', socios: 'Marina Exemplo, 50%\nRicardo Exemplo, 50%', responsavel: 'Equipe fiscal'
      },
      guias: guiasDe(['DARF da CBS', 'ICMS', 'FGTS Digital', 'DARF previdenciário (INSS)'], [1834200, 921500, 312400, 548700]),
      certidoes: certidoesDe([95, 22, 130, -4, 60]),
      folha: folhaDe(14, 5230000),
      funcionarios: [
        { id: id(), nome: 'Ivo Demonstração', cargo: 'Motorista carreteiro', admissao: '2018-03-01', situacao: 'ativo', feriasAte: dia(45) },
        { id: id(), nome: 'Júlia Demonstração', cargo: 'Auxiliar administrativa', admissao: '2022-07-11', situacao: 'ativo', feriasAte: dia(200) },
        { id: id(), nome: 'Kleber Demonstração', cargo: 'Motorista carreteiro', admissao: '2020-11-23', situacao: 'ativo', feriasAte: dia(110) }
      ],
      faturamento: faturamentoDe(61500000),
      demonstrativos: [
        { id: id(), tipo: 'balancete', periodo: 'Janeiro a ' + nomeMes(mes(1)) + ' de ' + mes(1).slice(0, 4), referencia: dia(-10), arquivos: { arquivo: arq('balancete.pdf') }, criadoEm: dia(-6) + 'T12:00:00.000Z' },
        { id: id(), tipo: 'dre', periodo: 'Janeiro a ' + nomeMes(mes(1)) + ' de ' + mes(1).slice(0, 4), referencia: dia(-10), arquivos: { arquivo: arq('dre.pdf') }, criadoEm: dia(-6) + 'T12:00:00.000Z' }
      ],
      documentos: [
        { id: id(), categoria: 'societario', nome: 'Contrato social consolidado', arquivos: { arquivo: arq('contrato-social.pdf') } },
        { id: id(), categoria: 'licenca', nome: 'Registro na ANTT (RNTRC)', validade: dia(210), arquivos: { arquivo: arq('rntrc.pdf') } },
        { id: id(), categoria: 'certificado', nome: 'Certificado digital e-CNPJ A1', validade: dia(144) }
      ],
      honorarios: [{ id: id(), competencia: mes(0), valor: 280000, vencimento: dia(8), status: 'aberta', arquivos: { boleto: arq('boleto-honorarios.pdf') } }],
      pendencias: [
        { id: id(), titulo: 'Conferir os fornecedores com CBS ainda não recolhida', descricao: 'Há créditos de CBS parados porque o fornecedor não pagou. Veja a área Reforma tributária e diga quais notas quer recolher por RAD.', prazo: dia(5), status: 'aberta' }
      ],
      envios: [],
      solicitacoes: [],
      eventos: [],
      cbsApuracoes: [
        { id: id(), competencia: mes(1), situacao: 'em_conferencia', debitos: 5412000, creditosApropriados: 3120500, creditosPendentes: 684300, ajustes: -45800, saldoPagar: 2245700, limiteAjuste: fimDoMes, obs: 'Apuração apresentada pela Receita. Estamos conferindo os créditos de combustível e pneus antes de confirmar.', arquivos: { arquivo: arq('apuracao-cbs-' + mes(1) + '.pdf') }, criadoEm: dia(-1) + 'T12:00:00.000Z' },
        { id: id(), competencia: mes(2), situacao: 'confirmada', debitos: 5098000, creditosApropriados: 3264000, creditosPendentes: 0, ajustes: 0, saldoPagar: 1834000, arquivos: { arquivo: arq('apuracao-cbs-' + mes(2) + '.pdf') }, vistoEm: dia(-25) + 'T12:00:00.000Z' },
        { id: id(), competencia: mes(3), situacao: 'ajustada', debitos: 4876500, creditosApropriados: 2990000, creditosPendentes: 0, ajustes: 32000, saldoPagar: 1918500, obs: 'Ajuste positivo por nota de débito emitida.', arquivos: { arquivo: arq('apuracao-cbs-' + mes(3) + '.pdf') }, vistoEm: dia(-55) + 'T12:00:00.000Z' }
      ],
      cbsRad: [
        { id: id(), papel: 'adquirente', contraparte: 'Posto Fictício Combustíveis Ltda', documento: 'NF-e 48.211', emissao: dia(-24), valorCbs: 412300, situacao: 'pendente', obs: 'Fornecedor ainda não recolheu a CBS desta nota.' },
        { id: id(), papel: 'adquirente', contraparte: 'Pneus Modelo Comércio Ltda', documento: 'NF-e 9.034', emissao: dia(-19), valorCbs: 272000, valorRecolhido: 272000, situacao: 'darf_emitido', arquivos: { darf: arq('darf-rad-9034.pdf') }, criadoEm: dia(-1) + 'T12:00:00.000Z' },
        { id: id(), papel: 'adquirente', contraparte: 'Oficina Exemplo Peças e Serviços Ltda', documento: 'NF-e 1.877', emissao: dia(-40), valorCbs: 96400, valorRecolhido: 96400, situacao: 'credito_apropriado', arquivos: { darf: arq('darf-rad-1877.pdf'), comprovante: arq('comprovante-rad-1877.pdf') }, vistoEm: dia(-30) + 'T12:00:00.000Z' },
        { id: id(), papel: 'fornecedor', contraparte: 'Indústria Amostra de Alimentos S.A.', documento: 'CT-e 15.502', emissao: dia(-15), valorCbs: 188000, valorRecolhido: 188000, situacao: 'recolhido', obs: 'O cliente recolheu a CBS deste frete por RAD. Esse valor já abate o seu débito.' }
      ],
      cbsPuc: [
        { id: id(), contribuicao: 'cofins', trimestre: '1º trimestre de 2027', situacao: 'em_preparo', saldoInicial: 9420000, valorPedido: 3500000, valorUtilizado: 0, obs: 'Saldo credor de Cofins escriturado até dezembro de 2026.' },
        { id: id(), contribuicao: 'pis', trimestre: '1º trimestre de 2027', situacao: 'em_preparo', saldoInicial: 2045000, valorPedido: 760000, valorUtilizado: 0 }
      ]
    };

    estado = { dados: {}, kv: {} };
    amb.dados.gravar('empresas', [
      { id: 'aurora', nome: 'Padaria Aurora', cnpj: aurora.empresa.cnpj },
      { id: 'serra-azul', nome: 'Serra Azul Transportes', cnpj: serra.empresa.cnpj }
    ]);
    amb.dados.gravar('empresa/aurora', aurora);
    amb.dados.gravar('empresa/serra-azul', serra);
    amb.dados.gravar('usuarios', [
      { email: 'escritorio@demo.exemplo', nome: 'Equipe do escritório', perfil: 'escritorio', empresas: [], ativo: true },
      { email: 'cliente@demo.exemplo', nome: 'Marina', perfil: 'cliente', empresas: ['aurora', 'serra-azul'], ativo: true }
    ]);
    amb.dados.gravar('avisos', [
      { id: id(), titulo: 'Recesso de fim de ano', texto: 'O escritório atende em regime de plantão na última semana do ano. As guias com vencimento no período já estão publicadas no portal.', em: dia(-2) + 'T12:00:00.000Z' }
    ]);
    estado.nomes = nomesDemo;
    salvarEstado();
  }

  if (carregarEstado() && estado.nomes) nomesDemo = estado.nomes; else semear();
  var api = PortalNucleo.criar(amb);

  return {
    executar: function (req) { return api.executar(req); },
    /** Entra direto com um dos dois perfis de demonstração, sem passar pelo e-mail. */
    entrarComo: function (perfil) {
      var email = perfil === 'escritorio' ? 'escritorio@demo.exemplo' : 'cliente@demo.exemplo';
      amb.kv.remover('ped:' + email);
      api.executar({ acao: 'solicitarCodigo', email: email });
      return api.executar({ acao: 'entrar', email: email, codigo: ultimoCodigo[email] });
    },
    codigoDe: function (email) { return ultimoCodigo[String(email).trim().toLowerCase()] || null; },
    reiniciar: function () { enviados = {}; nomesDemo = {}; semear(); }
  };
})();
