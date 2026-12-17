/**
 * Telas do Portal Contabilidade Online.
 *
 * Uma página só, sem biblioteca. O estado fica em S, cada rota tem uma função
 * em PAGINAS que devolve HTML, e os cliques chegam por data-a (ver ACOES).
 * Todo texto vindo dos dados passa por esc() antes de entrar no HTML.
 */
(function () {
  'use strict';
  var N = window.PortalNucleo;
  var CFG = window.PORTAL_CONFIG || {};
  // Três modos: dentro do Apps Script (painel), ligado a um servidor por endereço, ou demonstração.
  var GAS = typeof google !== 'undefined' && google.script && google.script.run ? google.script.run : null;
  var DEMO = !GAS && !CFG.apiUrl;
  var memoria = {};
  var guarda = { // armazenamento do navegador, com reserva em memória se ele estiver bloqueado
    area: function () { return DEMO ? window.sessionStorage : window.localStorage; },
    getItem: function (k) { try { return this.area().getItem(k); } catch (e) { return memoria[k] || null; } },
    setItem: function (k, v) { memoria[k] = v; try { this.area().setItem(k, v); } catch (e) { /* segue em memória */ } },
    removeItem: function (k) { delete memoria[k]; try { this.area().removeItem(k); } catch (e) { /* segue */ } }
  };

  var S = { token: null, usuario: null, empresas: [], avisos: [], empresaId: null, dados: null, hoje: null, rota: 'inicio', filtro: {}, aberto: {}, usuarios: null, registro: null, login: { etapa: 'email', email: '' } };

  // ---------- utilidades ----------

  function esc(v) {
    return String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function brl(centavos) { return ((centavos || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function dataBr(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '—'; }
  function horaBr(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  var MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var MESES_LONGOS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  function mesBr(c) { return c ? MESES[Number(c.slice(5, 7)) - 1] + '/' + c.slice(0, 4) : '—'; }
  function diasAte(iso) { return Math.round((Date.parse(iso) - Date.parse(S.hoje)) / 864e5); }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  function ehEscritorio() { return S.usuario && S.usuario.perfil === 'escritorio'; }
  function lista(c) { return (S.dados && S.dados[c]) || []; }
  function porData(campo, desc) {
    return function (a, b) { var x = a[campo] || '', y = b[campo] || ''; return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1); };
  }
  function rotulo(colecao, nomeCampo, valor) {
    var campos = colecao === 'empresa' ? N.CAMPOS_EMPRESA : N.COLECOES[colecao].campos;
    for (var i = 0; i < campos.length; i++) {
      if (campos[i].nome === nomeCampo) {
        var o = campos[i].opcoes || [];
        for (var j = 0; j < o.length; j++) if (o[j][0] === valor) return o[j][1];
      }
    }
    return valor || '—';
  }
  function selo(texto, tom) { return '<span class="selo ' + (tom || '') + '">' + esc(texto) + '</span>'; }
  /** Selo de prazo: vencido, vence hoje ou vence em poucos dias. */
  function seloPrazo(iso, limite) {
    if (!iso) return '';
    var d = diasAte(iso);
    if (d < 0) return selo(d === -1 ? 'venceu ontem' : 'venceu há ' + (-d) + ' dias', 'ruim');
    if (d === 0) return selo('vence hoje', 'alerta');
    if (d <= (limite || 7)) return selo(d === 1 ? 'vence amanhã' : 'vence em ' + d + ' dias', 'alerta');
    return '';
  }
  function avisar(texto, erro) {
    var el = document.getElementById('aviso');
    el.textContent = texto;
    el.className = 'toast' + (erro ? ' erro' : '');
    el.hidden = false;
    clearTimeout(avisar.t);
    avisar.t = setTimeout(function () { el.hidden = true; }, erro ? 6000 : 3500);
  }

  // ---------- conversa com o servidor ----------

  function api(acao, params) {
    var req = Object.assign({ acao: acao, token: S.token }, params || {});
    var semRede = { ok: false, erro: { codigo: 'rede', mensagem: 'Sem conexão com o portal. Confira a internet e tente de novo.' } };
    var promessa = DEMO
      ? new Promise(function (ok) { setTimeout(function () { ok(window.PortalDemo.executar(req)); }, 60); })
      : GAS ? new Promise(function (ok) {
        GAS.withSuccessHandler(function (r) { ok(r || semRede); }).withFailureHandler(function () { ok(semRede); }).portalExecutar(req);
      })
      : fetch(CFG.apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(req), redirect: 'follow', credentials: 'omit' })
        .then(function (r) { return r.json(); })
        .catch(function () { return semRede; });
    return promessa.then(function (r) {
      if (r.ok) return r.dados;
      if (r.erro.codigo === 'sessao' && S.usuario) { encerrar(); }
      var e = new Error(r.erro.mensagem);
      e.codigo = r.erro.codigo;
      throw e;
    });
  }
  function comErro(promessa) { return promessa.catch(function (e) { avisar(e.message || 'Não foi possível concluir.', true); throw e; }); }

  function lerArquivo(input) {
    var f = input && input.files && input.files[0];
    if (!f) return Promise.resolve(null);
    if (f.size > 10 * 1024 * 1024) return Promise.reject(new Error('O arquivo passa de 10 MB.'));
    return new Promise(function (ok, falha) {
      var leitor = new FileReader();
      leitor.onload = function () { ok({ nome: f.name, mime: f.type || 'application/octet-stream', base64: String(leitor.result).split(',')[1] || '' }); };
      leitor.onerror = function () { falha(new Error('Não foi possível ler o arquivo.')); };
      leitor.readAsDataURL(f);
    });
  }

  // ---------- sessão ----------

  function encerrar() {
    S.token = null; S.usuario = null; S.dados = null;
    guarda.removeItem('portal.token');
    S.login = { etapa: 'email', email: '' };
    desenhar();
  }

  function iniciarSessao() {
    return api('sessao').then(function (d) {
      S.usuario = d.usuario; S.empresas = d.empresas; S.avisos = d.avisos;
      var salvo = guarda.getItem('portal.empresa');
      var existe = S.empresas.some(function (e) { return e.id === salvo; });
      S.empresaId = existe ? salvo : (S.empresas[0] ? S.empresas[0].id : null);
      if (!S.empresaId) { S.dados = null; S.rota = ehEscritorio() ? 'acessos' : 'inicio'; return prepararRota(); }
      return carregarEmpresa();
    });
  }
  function carregarEmpresa() {
    return api('painel', { empresaId: S.empresaId }).then(function (d) {
      S.dados = d.dados; S.hoje = d.hoje;
      guarda.setItem('portal.empresa', S.empresaId);
      return prepararRota();
    });
  }
  /** Carrega o que a rota atual precisa além dos dados da empresa. */
  function prepararRota() {
    if (S.rota === 'acessos' && ehEscritorio()) return api('listarUsuarios').then(function (d) { S.usuarios = d.usuarios; });
    if (S.rota === 'registro' && ehEscritorio()) return api('registro', { empresaId: S.empresaId }).then(function (d) { S.registro = d.registro; });
    return Promise.resolve();
  }
  function recarregar() { return comErro(carregarEmpresa()).then(desenhar); }

  // ---------- componentes ----------

  function tabela(colunas, itens, vazio) {
    if (!itens.length) return '<p class="vazio">' + esc(vazio || 'Nada por aqui ainda.') + '</p>';
    return '<div class="rolagem"><table class="tabela"><thead><tr>' +
      colunas.map(function (c) { return '<th' + (c.num ? ' class="num"' : '') + '>' + esc(c.t) + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      itens.map(function (item) {
        return '<tr>' + colunas.map(function (c) {
          return '<td data-rotulo="' + esc(c.t) + '"' + (c.num ? ' class="num"' : '') + '>' + c.f(item) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function botoesArquivo(colecao, item) {
    var arqs = item.arquivos || {};
    var nomes = {};
    (N.COLECOES[colecao].arquivos || []).forEach(function (a) { nomes[a[0]] = a[1]; });
    nomes.resposta = 'Anexo da resposta';
    return Object.keys(arqs).map(function (k) {
      return '<button class="bt bt-leve" data-a="abrir" data-id="' + esc(arqs[k].id) + '" title="' + esc(arqs[k].nome) + '">Visualizar ' + esc(minuscula(nomes[k] || 'arquivo')) + '</button>';
    }).join('');
  }

  /** "Guia (PDF)" vira "guia"; siglas como "DARF de RAD" ficam como estão. */
  function minuscula(t) {
    t = t.replace(/\s*\(PDF\)$/, '');
    return /^[A-ZÀ-Ú][a-zà-ú]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t;
  }

  function acoesEscritorio(colecao, item) {
    if (!ehEscritorio()) return '';
    return '<button class="bt bt-leve" data-a="editar" data-colecao="' + colecao + '" data-id="' + esc(item.id) + '">Editar</button>' +
      '<button class="bt bt-leve perigo" data-a="excluir" data-colecao="' + colecao + '" data-id="' + esc(item.id) + '">Excluir</button>';
  }
  function botaoPublicar(colecao, texto) {
    return ehEscritorio() ? '<button class="bt bt-principal" data-a="novo" data-colecao="' + colecao + '">' + esc(texto) + '</button>' : '';
  }
  /** Para o escritório: o cliente já abriu este item? */
  function vistoPeloCliente(item) {
    if (!ehEscritorio() || !item.arquivos) return '';
    return '<small class="visto">' + (item.vistoEm ? 'Cliente abriu em ' + esc(horaBr(item.vistoEm)) : 'Cliente ainda não abriu') + '</small>';
  }
  function novo(item) {
    return !ehEscritorio() && item.arquivos && !item.vistoEm && item.criadoEm ? ' ' + selo('novo', 'info') : '';
  }
  function cabecalho(titulo, sub, acoes) {
    return '<div class="cab"><div><h1>' + esc(titulo) + '</h1>' + (sub ? '<p class="sub">' + sub + '</p>' : '') + '</div><div class="cab-acoes">' + (acoes || '') + '</div></div>';
  }
  function cartao(titulo, corpo, extra) {
    return '<section class="cartao ' + (extra || '') + '">' + (titulo ? '<h2>' + titulo + '</h2>' : '') + corpo + '</section>';
  }
  function chips(grupo, opcoes) {
    var atual = S.filtro[grupo] || opcoes[0][0];
    return '<div class="chips" role="tablist">' + opcoes.map(function (o) {
      return '<button role="tab" aria-selected="' + (o[0] === atual) + '" class="chip' + (o[0] === atual ? ' ativo' : '') + '" data-a="filtro" data-grupo="' + grupo + '" data-valor="' + o[0] + '">' + esc(o[1]) + '</button>';
    }).join('') + '</div>';
  }

  // ---------- páginas ----------

  var PAGINAS = {};

  PAGINAS.inicio = function () {
    var guiasAbertas = lista('guias').filter(function (g) { return g.status !== 'paga'; }).sort(porData('vencimento'));
    var totalAberto = guiasAbertas.reduce(function (s, g) { return s + g.valor; }, 0);
    var pend = lista('pendencias').filter(function (p) { return p.status === 'aberta' || !p.status; }).sort(porData('prazo'));
    var cert = lista('certidoes');
    var certRuins = cert.filter(function (c) { return c.situacao === 'positiva' || (c.validade && c.validade < S.hoje); });
    var certPerto = cert.filter(function (c) { return c.validade && c.validade >= S.hoje && diasAte(c.validade) <= 15; });
    var fat = lista('faturamento').slice().sort(porData('competencia', true))[0];
    var agenda = N.montarAgenda(S.dados, S.hoje).filter(function (i) { return diasAte(i.data) <= 30; }).slice(0, 8);
    var nome = S.usuario.nome ? ', ' + esc(S.usuario.nome.split(' ')[0]) : '';

    var resumo = '<div class="resumo">' +
      '<a class="indicador" href="#/guias"><span>A pagar</span><strong>' + brl(totalAberto) + '</strong><small>' +
        (guiasAbertas.length ? plural(guiasAbertas.length, 'guia em aberto', 'guias em aberto') + '. Próxima em ' + dataBr(guiasAbertas[0].vencimento) : 'Nenhuma guia em aberto') + '</small></a>' +
      '<a class="indicador' + (pend.length ? ' atencao' : '') + '" href="#/enviar"><span>' + (ehEscritorio() ? 'Aguardando o cliente' : 'O escritório espera de você') + '</span><strong>' + (pend.length ? plural(pend.length, 'pendência', 'pendências') : 'Nada pendente') + '</strong><small>' +
        (pend.length ? (ehEscritorio() ? 'O cliente ainda não respondeu' : 'Responda por aqui mesmo') : 'Tudo em dia') + '</small></a>' +
      '<a class="indicador' + (certRuins.length ? ' critico' : certPerto.length ? ' atencao' : '') + '" href="#/certidoes"><span>Situação fiscal</span><strong>' +
        (certRuins.length ? 'Precisa de atenção' : cert.length ? 'Regular' : 'Sem certidões') + '</strong><small>' +
        (certRuins.length ? plural(certRuins.length, 'certidão vencida ou positiva', 'certidões vencidas ou positivas') : certPerto.length ? plural(certPerto.length, 'certidão vence', 'certidões vencem') + ' em até 15 dias' : plural(cert.length, 'certidão válida', 'certidões válidas')) + '</small></a>' +
      '<a class="indicador" href="#/faturamento"><span>Faturamento' + (fat ? ' de ' + mesBr(fat.competencia) : '') + '</span><strong>' + (fat ? brl(fat.valor) : '—') + '</strong><small>Ver os últimos 12 meses</small></a>' +
      '</div>';

    var blocoAgenda = cartao('Próximos vencimentos e prazos',
      agenda.length ? '<ul class="linhas">' + agenda.map(function (i) {
        return '<li><a href="#/' + ROTA_DA_COLECAO[i.colecao] + '"><span class="dia' + (i.atrasado ? ' ruim' : '') + '">' + dataBr(i.data).slice(0, 5) + '</span><span>' + esc(i.titulo) + '</span>' + seloPrazo(i.data, 5) + '</a></li>';
      }).join('') + '</ul><p><a href="#/agenda">Ver a agenda completa</a></p>' : '<p class="vazio">Nenhum vencimento nos próximos 30 dias.</p>');

    var blocoPend = cartao(ehEscritorio() ? 'Pendências aguardando o cliente' : 'O que o escritório precisa de você',
      pend.length ? '<ul class="linhas">' + pend.map(function (p) {
        return '<li><div><strong>' + esc(p.titulo) + '</strong>' + (p.prazo ? ' <small>até ' + dataBr(p.prazo) + '</small> ' + seloPrazo(p.prazo, 3) : '') + '</div>' +
          (ehEscritorio() ? '' : '<button class="bt bt-leve" data-a="responder-pendencia" data-id="' + esc(p.id) + '">Responder</button>') + '</li>';
      }).join('') + '</ul>' : '<p class="vazio">Nenhuma pendência. Quando o escritório precisar de um documento ou de uma resposta sua, aparece aqui.</p>');

    var novidades = [];
    ['guias', 'certidoes', 'folha', 'demonstrativos', 'documentos', 'cbsApuracoes', 'cbsRad', 'cbsPuc'].forEach(function (c) {
      lista(c).forEach(function (item) {
        if (item.criadoEm && diasAte(item.criadoEm.slice(0, 10)) >= -15) novidades.push({ c: c, item: item });
      });
    });
    novidades.sort(function (a, b) { return a.item.criadoEm < b.item.criadoEm ? 1 : -1; });
    var blocoNovo = cartao('Publicado nos últimos 15 dias',
      novidades.length ? '<ul class="linhas">' + novidades.slice(0, 7).map(function (n) {
        return '<li><a href="#/' + ROTA_DA_COLECAO[n.c] + '"><span class="dia">' + dataBr(n.item.criadoEm.slice(0, 10)).slice(0, 5) + '</span><span>' + esc(N.COLECOES[n.c].rotulo) + ': ' + esc(tituloDoItem(n.c, n.item)) + '</span>' + novo(n.item) + '</a></li>';
      }).join('') + '</ul>' : '<p class="vazio">Nada novo nos últimos dias.</p>');

    var blocoAvisos = S.avisos.length ? cartao('Avisos do escritório', S.avisos.slice(0, 3).map(function (a) {
      return '<article class="recado"><strong>' + esc(a.titulo) + '</strong><small>' + dataBr(a.em.slice(0, 10)) + '</small><p>' + esc(a.texto) + '</p></article>';
    }).join('')) : '';

    var blocoEscritorio = '';
    if (ehEscritorio()) {
      var envios = lista('envios').filter(function (e) { return e.status !== 'conferido'; }).length;
      var resp = lista('pendencias').filter(function (p) { return p.status === 'respondida'; }).length;
      var sol = lista('solicitacoes').filter(function (s) { return s.status !== 'concluida'; }).length;
      var naoVistas = guiasAbertas.filter(function (g) { return g.arquivos && !g.vistoEm; }).length;
      blocoEscritorio = cartao('Para o escritório conferir nesta empresa', '<ul class="linhas">' +
        '<li><a href="#/enviar"><span>Documentos enviados pelo cliente e ainda não conferidos</span><strong>' + envios + '</strong></a></li>' +
        '<li><a href="#/enviar"><span>Pendências já respondidas pelo cliente</span><strong>' + resp + '</strong></a></li>' +
        '<li><a href="#/solicitacoes"><span>Solicitações em aberto</span><strong>' + sol + '</strong></a></li>' +
        '<li><a href="#/guias"><span>Guias em aberto que o cliente ainda não abriu</span><strong>' + naoVistas + '</strong></a></li></ul>', 'destaque');
    }

    return cabecalho('Olá' + nome, esc(nomeEmpresaAtual()) + (S.dados.empresa.cnpj ? ' · CNPJ ' + esc(S.dados.empresa.cnpj) : '')) +
      resumo + blocoEscritorio + '<div class="colunas">' + blocoAgenda + blocoPend + blocoNovo + blocoAvisos + '</div>';
  };

  PAGINAS.guias = function () {
    var f = S.filtro.guias || 'aberta';
    var todas = lista('guias').slice();
    var itens = todas.filter(function (g) { return f === 'todas' || (f === 'paga') === (g.status === 'paga'); })
      .sort(porData('vencimento', f !== 'aberta'));
    var total = todas.filter(function (g) { return g.status !== 'paga'; }).reduce(function (s, g) { return s + g.valor; }, 0);
    return cabecalho('Impostos e guias', 'Total em aberto: <strong>' + brl(total) + '</strong>', botaoPublicar('guias', 'Publicar guia')) +
      chips('guias', [['aberta', 'Em aberto'], ['paga', 'Pagas'], ['todas', 'Todas']]) +
      cartao('', tabela([
        { t: 'Tributo', f: function (g) { return '<strong>' + esc(g.tributo) + '</strong>' + novo(g) + (g.obs ? '<small>' + esc(g.obs) + '</small>' : '') + vistoPeloCliente(g); } },
        { t: 'Competência', f: function (g) { return mesBr(g.competencia); } },
        { t: 'Vencimento', f: function (g) { return dataBr(g.vencimento) + ' ' + (g.status === 'paga' ? '' : seloPrazo(g.vencimento)); } },
        { t: 'Valor', num: true, f: function (g) { return brl(g.valor); } },
        { t: 'Situação', f: function (g) { return g.status === 'paga' ? selo('Paga' + (g.pagaEm ? ' em ' + dataBr(g.pagaEm) : ''), 'bom') : selo('Em aberto', g.vencimento < S.hoje ? 'ruim' : ''); } },
        { t: 'Ações', f: function (g) {
          return '<div class="acoes">' + botoesArquivo('guias', g) +
            (g.linhaDigitavel && g.status !== 'paga' ? '<button class="bt bt-leve" data-a="copiar" data-texto="' + esc(g.linhaDigitavel) + '">Copiar código</button>' : '') +
            (g.status !== 'paga' ? '<button class="bt bt-leve" data-a="paguei" data-colecao="guias" data-id="' + esc(g.id) + '">Já paguei</button>' : '') +
            acoesEscritorio('guias', g) + '</div>';
        } }
      ], itens, f === 'aberta' ? 'Nenhuma guia em aberto. Quando o escritório publicar uma guia, ela aparece aqui.' : 'Nenhuma guia nesta lista.'));
  };

  PAGINAS.certidoes = function () {
    var itens = lista('certidoes').slice().sort(porData('validade'));
    var corpo = itens.length ? '<div class="grade">' + itens.map(function (c) {
      var vencida = c.validade && c.validade < S.hoje;
      var tom = c.situacao === 'positiva' || vencida ? 'ruim' : c.situacao === 'em_emissao' ? 'alerta' : 'bom';
      return '<article class="cartao certidao ' + tom + '"><h3>' + esc(c.nome) + novo(c) + '</h3>' +
        '<p>' + selo(vencida ? 'Vencida' : rotulo('certidoes', 'situacao', c.situacao), tom) + ' ' + (vencida ? '' : seloPrazo(c.validade, 30)) + '</p>' +
        '<dl><dt>Emissão</dt><dd>' + dataBr(c.emissao) + '</dd><dt>Validade</dt><dd>' + dataBr(c.validade) + '</dd></dl>' +
        (c.obs ? '<p><small>' + esc(c.obs) + '</small></p>' : '') + vistoPeloCliente(c) +
        '<div class="acoes">' + botoesArquivo('certidoes', c) + acoesEscritorio('certidoes', c) + '</div></article>';
    }).join('') + '</div>' : '<p class="vazio">Nenhuma certidão publicada ainda.</p>';
    return cabecalho('Certidões', 'Certidões de regularidade da empresa, com a validade de cada uma.',
      botaoPublicar('certidoes', 'Publicar certidão') + (ehEscritorio() ? '' : '<button class="bt" data-a="nova-solicitacao" data-tipo="certidao" data-assunto="Preciso de uma certidão">Pedir uma certidão</button>')) + corpo;
  };

  PAGINAS.folha = function () {
    var folhas = lista('folha').slice().sort(function (a, b) { return a.competencia === b.competencia ? (a.tipo < b.tipo ? -1 : 1) : (a.competencia < b.competencia ? 1 : -1); });
    var func = lista('funcionarios').slice().sort(porData('nome'));
    return cabecalho('Folha e pessoal', 'Resumo da folha, holerites e quadro de funcionários.',
      botaoPublicar('folha', 'Publicar folha') +
      (ehEscritorio() ? '' : '<button class="bt" data-a="nova-solicitacao" data-tipo="admissao" data-assunto="Admissão de funcionário">Pedir admissão</button><button class="bt" data-a="nova-solicitacao" data-tipo="rescisao" data-assunto="Rescisão ou férias">Pedir rescisão ou férias</button>')) +
      cartao('Folhas de pagamento', tabela([
        { t: 'Competência', f: function (x) { return '<strong>' + mesBr(x.competencia) + '</strong>' + novo(x) + vistoPeloCliente(x); } },
        { t: 'Tipo', f: function (x) { return esc(rotulo('folha', 'tipo', x.tipo)); } },
        { t: 'Pessoas', num: true, f: function (x) { return x.funcionarios === undefined ? '—' : x.funcionarios; } },
        { t: 'Bruto', num: true, f: function (x) { return x.bruto === undefined ? '—' : brl(x.bruto); } },
        { t: 'Líquido a pagar', num: true, f: function (x) { return x.liquido === undefined ? '—' : '<strong>' + brl(x.liquido) + '</strong>'; } },
        { t: 'Encargos', num: true, f: function (x) { return x.encargos === undefined ? '—' : brl(x.encargos); } },
        { t: 'Arquivos', f: function (x) { return '<div class="acoes">' + botoesArquivo('folha', x) + acoesEscritorio('folha', x) + '</div>'; } }
      ], folhas, 'Nenhuma folha publicada ainda.')) +
      cartao('Quadro de funcionários' + (ehEscritorio() ? ' <button class="bt bt-leve" data-a="novo" data-colecao="funcionarios">Incluir</button>' : ''), tabela([
        { t: 'Nome', f: function (x) { return '<strong>' + esc(x.nome) + '</strong>'; } },
        { t: 'Cargo', f: function (x) { return esc(x.cargo || '—'); } },
        { t: 'Admissão', f: function (x) { return dataBr(x.admissao); } },
        { t: 'Situação', f: function (x) { return selo(rotulo('funcionarios', 'situacao', x.situacao || 'ativo'), x.situacao === 'afastado' ? 'alerta' : x.situacao === 'desligado' ? '' : 'bom'); } },
        { t: 'Conceder férias até', f: function (x) { return x.feriasAte ? dataBr(x.feriasAte) + ' ' + seloPrazo(x.feriasAte, 60) : '—'; } },
        { t: '', f: function (x) { return '<div class="acoes">' + acoesEscritorio('funcionarios', x) + '</div>'; } }
      ], func, 'Nenhum funcionário cadastrado.'));
  };

  PAGINAS.faturamento = function () {
    var meses = lista('faturamento').slice().sort(porData('competencia')).slice(-12);
    var total = meses.reduce(function (s, m) { return s + m.valor; }, 0);
    var maior = meses.reduce(function (s, m) { return Math.max(s, m.valor); }, 1);
    var limite = S.dados.empresa.limiteAnual;
    var decl = lista('demonstrativos').filter(function (d) { return d.tipo === 'declaracao_faturamento'; }).sort(porData('referencia', true));
    var grafico = meses.length ? '<div class="barras" role="img" aria-label="Faturamento dos últimos ' + meses.length + ' meses">' + meses.map(function (m) {
      return '<div class="barra" title="' + mesBr(m.competencia) + ': ' + brl(m.valor) + '"><span class="valor">' + (m.valor / 100000).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + '</span><i style="height:calc((100% - 44px) * ' + Math.max(0.03, m.valor / maior).toFixed(3) + ')"></i><span class="mes">' + MESES[Number(m.competencia.slice(5)) - 1] + '</span></div>';
    }).join('') + '</div><p class="legenda">Valores em milhares de reais.</p>' : '<p class="vazio">O escritório ainda não publicou o faturamento.</p>';
    var uso = limite ? '<div class="uso"><div class="uso-topo"><span>Uso do limite anual do regime (' + brl(limite) + ')</span><strong>' + Math.round(total / limite * 100) + '%</strong></div><div class="trilho"><i class="' + (total / limite > 0.8 ? 'alerta' : '') + '" style="width:' + Math.min(100, Math.round(total / limite * 100)) + '%"></i></div><small>Soma dos últimos 12 meses publicados. O escritório acompanha o enquadramento oficial.</small></div>' : '';
    return cabecalho('Faturamento', 'Faturamento mês a mês e declaração de faturamento.',
      botaoPublicar('faturamento', 'Lançar faturamento do mês') +
      (ehEscritorio() ? '' : '<button class="bt bt-principal" data-a="nova-solicitacao" data-tipo="declaracao" data-assunto="Declaração de faturamento">Pedir declaração de faturamento</button>')) +
      '<div class="resumo">' +
      '<div class="indicador"><span>Últimos ' + meses.length + ' meses</span><strong>' + brl(total) + '</strong></div>' +
      '<div class="indicador"><span>Média mensal</span><strong>' + brl(meses.length ? Math.round(total / meses.length) : 0) + '</strong></div>' +
      '<div class="indicador"><span>Último mês publicado</span><strong>' + (meses.length ? brl(meses[meses.length - 1].valor) : '—') + '</strong><small>' + (meses.length ? mesBr(meses[meses.length - 1].competencia) : '') + '</small></div></div>' +
      cartao('Últimos 12 meses', grafico + uso) +
      cartao('Declarações de faturamento emitidas', tabela([
        { t: 'Período', f: function (d) { return '<strong>' + esc(d.periodo) + '</strong>' + novo(d); } },
        { t: 'Emitida em', f: function (d) { return dataBr(d.referencia); } },
        { t: 'Arquivo', f: function (d) { return '<div class="acoes">' + botoesArquivo('demonstrativos', d) + '</div>'; } }
      ], decl, 'Nenhuma declaração emitida. Use o botão acima para pedir uma.')) +
      cartao('Mês a mês', tabela([
        { t: 'Competência', f: function (m) { return mesBr(m.competencia); } },
        { t: 'Faturamento', num: true, f: function (m) { return brl(m.valor); } },
        { t: '', f: function (m) { return '<div class="acoes">' + acoesEscritorio('faturamento', m) + '</div>'; } }
      ], meses.slice().reverse(), 'Sem lançamentos.'));
  };

  PAGINAS.contabil = function () {
    var itens = lista('demonstrativos').filter(function (d) { return d.tipo !== 'declaracao_faturamento'; }).sort(porData('referencia', true));
    return cabecalho('Contábil', 'Balancete, DRE, balanço e outros demonstrativos assinados pelo escritório.',
      botaoPublicar('demonstrativos', 'Publicar demonstrativo') +
      (ehEscritorio() ? '' : '<button class="bt" data-a="nova-solicitacao" data-tipo="outro" data-assunto="Preciso de um demonstrativo contábil">Pedir um demonstrativo</button>')) +
      cartao('', tabela([
        { t: 'Demonstrativo', f: function (d) { return '<strong>' + esc(rotulo('demonstrativos', 'tipo', d.tipo)) + '</strong>' + novo(d) + (d.obs ? '<small>' + esc(d.obs) + '</small>' : '') + vistoPeloCliente(d); } },
        { t: 'Período', f: function (d) { return esc(d.periodo); } },
        { t: 'Referência', f: function (d) { return dataBr(d.referencia); } },
        { t: 'Arquivo', f: function (d) { return '<div class="acoes">' + botoesArquivo('demonstrativos', d) + acoesEscritorio('demonstrativos', d) + '</div>'; } }
      ], itens, 'Nenhum demonstrativo publicado ainda.'));
  };

  PAGINAS.reforma = function () {
    var e = S.dados.empresa;
    var aps = lista('cbsApuracoes').slice().sort(porData('competencia', true));
    var rad = lista('cbsRad').slice().sort(porData('emissao', true));
    var puc = lista('cbsPuc');
    var atual = aps[0];
    var html = cabecalho('Reforma tributária', 'Apuração assistida da CBS, recolhimento pelo adquirente (RAD) e uso dos créditos de PIS e Cofins (PUC).',
      (ehEscritorio() ? '' : '<button class="bt" data-a="nova-solicitacao" data-tipo="reforma" data-assunto="Dúvida sobre a reforma tributária">Tirar uma dúvida</button>'));

    if (e.regimeCbs === 'simples' && !aps.length && !rad.length && !puc.length) {
      html += cartao('Sua empresa recolhe a CBS dentro do Simples Nacional',
        '<p>Neste enquadramento, a CBS e o IBS continuam dentro da guia do Simples (DAS), que você encontra em <a href="#/guias">Impostos e guias</a>. A apuração assistida, o RAD e o PUC valem para quem está no regime regular.</p>' +
        '<p>Se os seus clientes forem empresas que aproveitam crédito, pode valer a pena recolher a CBS e o IBS por fora do Simples. O escritório avalia isso com você.</p>' +
        '<p><button class="bt bt-principal" data-a="nova-solicitacao" data-tipo="reforma" data-assunto="Quero avaliar a CBS por fora do Simples">Pedir essa avaliação</button></p>');
    }

    // 1. Apuração assistida
    var passo = atual ? { aguardando: 0, apresentada: 1, em_conferencia: 2, ajustada: 3, confirmada: 3 }[atual.situacao] : -1;
    var trilha = ['A Receita monta a apuração com as notas', 'A Receita apresenta o saldo', 'O escritório confere e ajusta', atual && atual.situacao === 'ajustada' ? 'Ajustada pelo escritório' : 'Confirmada'];
    var blocoAtual = atual ? '<div class="apuracao">' +
      '<ol class="trilha">' + trilha.map(function (t, i) { return '<li class="' + (i < passo ? 'feito' : i === passo ? 'atual' : '') + '">' + esc(t) + '</li>'; }).join('') + '</ol>' +
      '<div class="conta">' +
      '<div><span>Débitos das suas vendas</span><strong>' + brl(atual.debitos) + '</strong></div>' +
      '<div><span>Créditos apropriados</span><strong>− ' + brl(atual.creditosApropriados) + '</strong></div>' +
      (atual.ajustes ? '<div><span>Ajustes</span><strong>' + (atual.ajustes < 0 ? '− ' : '+ ') + brl(Math.abs(atual.ajustes)) + '</strong></div>' : '') +
      '<div class="total"><span>Saldo a pagar</span><strong>' + brl(atual.saldoPagar) + '</strong></div></div>' +
      (atual.creditosPendentes ? '<p class="nota alerta"><strong>' + brl(atual.creditosPendentes) + ' em créditos ainda não valem.</strong> O crédito só é apropriado quando a CBS da compra é paga. Veja abaixo, no RAD, as notas em que o fornecedor não recolheu.</p>' : '') +
      (atual.limiteAjuste && passo < 3 ? '<p class="nota">Prazo para o escritório ajustar esta apuração: <strong>' + dataBr(atual.limiteAjuste) + '</strong> ' + seloPrazo(atual.limiteAjuste, 10) + '. Sem ajuste até lá, vale o saldo apresentado pela Receita.</p>' : '') +
      (atual.obs ? '<p class="nota">' + esc(atual.obs) + '</p>' : '') +
      '<div class="acoes">' + botoesArquivo('cbsApuracoes', atual) + '</div></div>' : '<p class="vazio">Nenhuma apuração publicada ainda.</p>';
    html += cartao('Apuração assistida da CBS' + (atual ? ' · ' + mesBr(atual.competencia) + ' ' + selo(rotulo('cbsApuracoes', 'situacao', atual.situacao), passo >= 3 ? 'bom' : 'alerta') : '') +
      (ehEscritorio() ? ' <button class="bt bt-leve" data-a="novo" data-colecao="cbsApuracoes">Publicar apuração</button>' : ''), blocoAtual +
      (aps.length ? '<h3>Histórico</h3>' + tabela([
        { t: 'Período', f: function (a) { return '<strong>' + mesBr(a.competencia) + '</strong>' + novo(a); } },
        { t: 'Situação', f: function (a) { return selo(rotulo('cbsApuracoes', 'situacao', a.situacao), a.situacao === 'confirmada' || a.situacao === 'ajustada' ? 'bom' : 'alerta'); } },
        { t: 'Débitos', num: true, f: function (a) { return brl(a.debitos); } },
        { t: 'Créditos', num: true, f: function (a) { return brl(a.creditosApropriados); } },
        { t: 'Saldo a pagar', num: true, f: function (a) { return '<strong>' + brl(a.saldoPagar) + '</strong>'; } },
        { t: '', f: function (a) { return '<div class="acoes">' + botoesArquivo('cbsApuracoes', a) + acoesEscritorio('cbsApuracoes', a) + '</div>'; } }
      ], aps) : ''));

    // 2. RAD
    var compras = rad.filter(function (r) { return r.papel === 'adquirente'; });
    var vendas = rad.filter(function (r) { return r.papel === 'fornecedor'; });
    var parado = compras.filter(function (r) { return r.situacao === 'pendente'; }).reduce(function (s, r) { return s + r.valorCbs; }, 0);
    var colunasRad = function (nomeContraparte) {
      return [
        { t: nomeContraparte, f: function (r) { return '<strong>' + esc(r.contraparte) + '</strong>' + novo(r) + (r.obs ? '<small>' + esc(r.obs) + '</small>' : ''); } },
        { t: 'Nota', f: function (r) { return esc(r.documento) + (r.emissao ? '<small>' + dataBr(r.emissao) + '</small>' : ''); } },
        { t: 'CBS da nota', num: true, f: function (r) { return brl(r.valorCbs); } },
        { t: 'Recolhido por RAD', num: true, f: function (r) { return r.valorRecolhido ? brl(r.valorRecolhido) : '—'; } },
        { t: 'Situação', f: function (r) { return selo(rotulo('cbsRad', 'situacao', r.situacao), r.situacao === 'pendente' ? 'ruim' : r.situacao === 'darf_emitido' ? 'alerta' : 'bom'); } },
        { t: 'Ações', f: function (r) {
          return '<div class="acoes">' + botoesArquivo('cbsRad', r) +
            (!ehEscritorio() && r.papel === 'adquirente' && r.situacao === 'pendente' ? '<button class="bt bt-leve" data-a="nova-solicitacao" data-tipo="reforma" data-assunto="Recolher por RAD a ' + esc(r.documento) + '" data-texto="Quero recolher por RAD a CBS da ' + esc(r.documento) + ', de ' + esc(r.contraparte) + ', no valor de ' + brl(r.valorCbs) + '. Podem emitir o DARF?">Pedir o DARF de RAD</button>' : '') +
            acoesEscritorio('cbsRad', r) + '</div>';
        } }
      ];
    };
    html += cartao('RAD: recolhimento pelo adquirente' + (ehEscritorio() ? ' <button class="bt bt-leve" data-a="novo" data-colecao="cbsRad">Incluir nota</button>' : ''),
      '<p>Quando o fornecedor não paga a CBS de uma nota, o seu crédito fica parado. Pelo RAD, a sua empresa paga essa CBS direto à Receita, por um DARF, desconta o valor do pagamento ao fornecedor e garante o crédito.</p>' +
      (parado ? '<p class="nota alerta"><strong>' + brl(parado) + ' em créditos parados</strong> por falta de recolhimento do fornecedor.</p>' : '') +
      '<h3>Suas compras</h3>' + tabela(colunasRad('Fornecedor'), compras, 'Nenhuma compra com crédito pendente ou recolhida por RAD.') +
      '<h3>Suas vendas pagas pelo cliente por RAD</h3>' + tabela(colunasRad('Cliente'), vendas, 'Nenhum cliente recolheu a CBS das suas vendas por RAD.'));

    // 3. PUC
    html += cartao('PUC: créditos de PIS e Cofins usados na CBS' + (ehEscritorio() ? ' <button class="bt bt-leve" data-a="novo" data-colecao="cbsPuc">Incluir pedido</button>' : ''),
      '<p>O saldo credor de PIS e Cofins que a empresa tinha no fim de 2026 não se perde. O Pedido de Utilização de Crédito (PUC) é o pedido feito à Receita para usar esse saldo no pagamento da CBS.</p>' +
      (puc.length ? '<div class="grade">' + puc.map(function (p) {
        var base = p.saldoInicial || p.valorPedido || 0;
        var usado = p.valorUtilizado || 0;
        return '<article class="cartao puc"><h3>' + esc(rotulo('cbsPuc', 'contribuicao', p.contribuicao)) + ' · ' + esc(p.trimestre) + '</h3>' +
          '<p>' + selo(rotulo('cbsPuc', 'situacao', p.situacao), p.situacao === 'deferido' ? 'bom' : p.situacao === 'indeferido' ? 'ruim' : 'alerta') + (p.protocoloEm ? ' <small>protocolado em ' + dataBr(p.protocoloEm) + '</small>' : '') + '</p>' +
          '<dl><dt>Saldo credor no início</dt><dd>' + (p.saldoInicial === undefined ? '—' : brl(p.saldoInicial)) + '</dd>' +
          '<dt>Valor pedido</dt><dd>' + (p.valorPedido === undefined ? '—' : brl(p.valorPedido)) + '</dd>' +
          '<dt>Já usado na CBS</dt><dd>' + brl(usado) + '</dd></dl>' +
          (base ? '<div class="trilho"><i style="width:' + Math.min(100, Math.round(usado / base * 100)) + '%"></i></div>' : '') +
          (p.obs ? '<p><small>' + esc(p.obs) + '</small></p>' : '') +
          '<div class="acoes">' + botoesArquivo('cbsPuc', p) + acoesEscritorio('cbsPuc', p) + '</div></article>';
      }).join('') + '</div>' : '<p class="vazio">Nenhum pedido registrado. Se a empresa tinha saldo credor de PIS e Cofins em dezembro de 2026, o escritório registra o pedido aqui.</p>'));

    html += cartao('Entenda em um minuto',
      '<details><summary>O que é a apuração assistida</summary><p>A própria Receita Federal soma a CBS das notas que a sua empresa emitiu (débitos) e das notas de compra já pagas (créditos) e apresenta o saldo do mês. O escritório confere, ajusta o que estiver errado e confirma. Se ninguém se manifestar no prazo, o saldo apresentado passa a valer.</p></details>' +
      '<details><summary>O que é o RAD</summary><p>Recolhimento pelo adquirente. É opcional e vale nas operações entre empresas. Quem compra paga a CBS da nota direto ao governo e paga ao fornecedor só o valor líquido. A vantagem é não depender do fornecedor para ter o crédito.</p></details>' +
      '<details><summary>O que é o PUC</summary><p>Pedido de Utilização de Crédito. É o pedido, feito pelo PER/DCOMP Web da Receita, para usar o saldo credor de PIS e Cofins acumulado até dezembro de 2026 no abatimento da CBS.</p></details>' +
      '<p><small>Texto informativo. As regras da reforma ainda estão sendo detalhadas pela Receita Federal, e o escritório confirma o que vale para a sua empresa.</small></p>');
    return html;
  };

  PAGINAS.documentos = function () {
    var itens = lista('documentos');
    var cats = N.COLECOES.documentos.campos[0].opcoes;
    var corpo = cats.map(function (cat) {
      var grupo = itens.filter(function (d) { return d.categoria === cat[0]; }).sort(porData('nome'));
      if (!grupo.length) return '';
      return cartao(esc(cat[1]), '<ul class="linhas">' + grupo.map(function (d) {
        return '<li><div><strong>' + esc(d.nome) + '</strong>' + novo(d) + (d.validade ? ' <small>válido até ' + dataBr(d.validade) + '</small> ' + seloPrazo(d.validade, 30) : '') + (d.obs ? '<small>' + esc(d.obs) + '</small>' : '') + '</div>' +
          '<div class="acoes">' + botoesArquivo('documentos', d) + acoesEscritorio('documentos', d) + '</div></li>';
      }).join('') + '</ul>');
    }).join('');
    return cabecalho('Documentos da empresa', 'Contrato social, cadastros, alvarás, certificado digital e procurações.', botaoPublicar('documentos', 'Publicar documento')) +
      (corpo || '<p class="vazio">Nenhum documento publicado ainda.</p>');
  };

  PAGINAS.enviar = function () {
    var pend = lista('pendencias').slice().sort(porData('prazo'));
    var abertas = pend.filter(function (p) { return p.status !== 'resolvida'; });
    var resolvidas = pend.filter(function (p) { return p.status === 'resolvida'; });
    var envios = lista('envios').slice().sort(porData('em', true));
    var cats = N.COLECOES.envios.campos[1].opcoes;
    var formulario = '<form data-f="enviar" class="form">' +
      '<label>O que é este arquivo<input name="descricao" required maxlength="200" placeholder="Ex.: extrato bancário de novembro"></label>' +
      '<div class="dupla"><label>Categoria<select name="categoria">' + cats.map(function (c) { return '<option value="' + c[0] + '">' + esc(c[1]) + '</option>'; }).join('') + '</select></label>' +
      '<label>Competência<input type="month" name="competencia"></label></div>' +
      '<label>Arquivo (até 10 MB)<input type="file" name="arquivo" required accept=".pdf,.png,.jpg,.jpeg,.xls,.xlsx,.csv,.xml,.zip,.doc,.docx,.txt,.ofx"></label>' +
      '<button class="bt bt-principal" type="submit">Enviar ao escritório</button></form>';
    function linhaPendencia(p) {
      return '<li><div><strong>' + esc(p.titulo) + '</strong> ' + selo(rotulo('pendencias', 'status', p.status || 'aberta'), p.status === 'resolvida' ? 'bom' : p.status === 'respondida' ? 'info' : 'alerta') +
        (p.prazo && p.status !== 'resolvida' ? ' <small>até ' + dataBr(p.prazo) + '</small> ' + (p.status === 'respondida' ? '' : seloPrazo(p.prazo, 3)) : '') +
        (p.descricao ? '<small>' + esc(p.descricao) + '</small>' : '') +
        (p.resposta ? '<small class="resposta">Resposta: ' + esc(p.resposta) + '</small>' : '') + '</div>' +
        '<div class="acoes">' + botoesArquivo('pendencias', p) +
        (p.status !== 'resolvida' ? '<button class="bt bt-leve" data-a="responder-pendencia" data-id="' + esc(p.id) + '">' + (p.status === 'respondida' ? 'Responder de novo' : 'Responder') + '</button>' : '') +
        (ehEscritorio() && p.status !== 'resolvida' ? '<button class="bt bt-leve" data-a="marcar" data-colecao="pendencias" data-id="' + esc(p.id) + '" data-status="resolvida">Marcar como resolvida</button>' : '') +
        acoesEscritorio('pendencias', p) + '</div></li>';
    }
    return cabecalho('Enviar e pendências', 'Mande documentos ao escritório e veja o que ainda falta.', botaoPublicar('pendencias', 'Criar pendência')) +
      cartao(ehEscritorio() ? 'Pendências desta empresa' : 'O que o escritório precisa de você', abertas.length ? '<ul class="linhas">' + abertas.map(linhaPendencia).join('') + '</ul>' : '<p class="vazio">Nenhuma pendência em aberto.</p>') +
      '<div class="colunas">' + cartao('Enviar um documento', formulario) +
      cartao('Enviados', envios.length ? '<ul class="linhas">' + envios.map(function (x) {
        return '<li><div><strong>' + esc(x.descricao) + '</strong> ' + selo(rotulo('envios', 'status', x.status), x.status === 'conferido' ? 'bom' : 'info') +
          '<small>' + esc(rotulo('envios', 'categoria', x.categoria)) + (x.competencia ? ' · ' + mesBr(x.competencia) : '') + ' · enviado em ' + esc(horaBr(x.em)) + '</small></div>' +
          '<div class="acoes">' + botoesArquivo('envios', x) +
          (ehEscritorio() && x.status !== 'conferido' ? '<button class="bt bt-leve" data-a="marcar" data-colecao="envios" data-id="' + esc(x.id) + '" data-status="conferido">Marcar como conferido</button>' : '') + '</div></li>';
      }).join('') + '</ul>' : '<p class="vazio">Nenhum documento enviado ainda.</p>') + '</div>' +
      (resolvidas.length ? cartao('Pendências resolvidas', '<ul class="linhas">' + resolvidas.map(linhaPendencia).join('') + '</ul>') : '');
  };

  PAGINAS.solicitacoes = function () {
    var itens = lista('solicitacoes').slice().sort(porData('abertaEm', true));
    var tipos = {};
    N.TIPOS_SOLICITACAO.forEach(function (t) { tipos[t[0]] = t[1]; });
    var nomesStatus = { aberta: 'Aguardando o escritório', em_andamento: 'Em andamento', concluida: 'Concluída' };
    return cabecalho('Solicitações', 'Peça um serviço ou tire uma dúvida e acompanhe a resposta.', '<button class="bt bt-principal" data-a="nova-solicitacao">Nova solicitação</button>') +
      (itens.length ? itens.map(function (s) {
        var aberto = S.aberto[s.id];
        var ultima = s.mensagens[s.mensagens.length - 1];
        return '<section class="cartao conversa"><button class="conversa-topo" data-a="abrir-conversa" data-id="' + esc(s.id) + '" aria-expanded="' + !!aberto + '">' +
          '<span><strong>' + esc(s.assunto) + '</strong><small>' + esc(tipos[s.tipo] || 'Outro') + ' · aberta em ' + dataBr(s.abertaEm.slice(0, 10)) + ' · ' + plural(s.mensagens.length, 'mensagem', 'mensagens') + '</small></span>' +
          selo(nomesStatus[s.status], s.status === 'concluida' ? 'bom' : s.status === 'aberta' ? 'alerta' : 'info') + '</button>' +
          (aberto ? '<div class="mensagens">' + s.mensagens.map(function (m) {
            return '<div class="msg ' + (m.perfil === 'escritorio' ? 'do-escritorio' : 'do-cliente') + '"><small>' + esc(m.perfil === 'escritorio' ? (m.nome || 'Escritório') : (m.nome || m.email)) + ' · ' + esc(horaBr(m.em)) + '</small><p>' + esc(m.texto) + '</p></div>';
          }).join('') + '</div><form data-f="responder-solicitacao" data-id="' + esc(s.id) + '" class="form resposta-form">' +
            '<label>Sua mensagem<textarea name="texto" rows="3" required maxlength="4000"></textarea></label>' +
            (ehEscritorio() ? '<label>Situação<select name="status"><option value="em_andamento">Em andamento</option><option value="concluida">Concluída</option><option value="aberta">Aguardando o escritório</option></select></label>' : '') +
            '<div class="acoes"><button class="bt bt-principal" type="submit">Enviar mensagem</button>' + (ehEscritorio() ? '<button type="button" class="bt bt-leve perigo" data-a="excluir" data-colecao="solicitacoes" data-id="' + esc(s.id) + '">Excluir</button>' : '') + '</div></form>'
            : '<p class="previa">' + esc(ultima.texto.slice(0, 160)) + (ultima.texto.length > 160 ? '…' : '') + '</p>') + '</section>';
      }).join('') : '<p class="vazio">Nenhuma solicitação ainda. Use o botão acima para falar com o escritório.</p>');
  };

  PAGINAS.agenda = function () {
    var itens = N.montarAgenda(S.dados, S.hoje);
    var atrasados = itens.filter(function (i) { return i.atrasado; });
    var futuros = itens.filter(function (i) { return !i.atrasado; });
    var grupos = {};
    futuros.forEach(function (i) { (grupos[i.data.slice(0, 7)] = grupos[i.data.slice(0, 7)] || []).push(i); });
    var NOMES = { guia: 'Guia', honorario: 'Honorário', certidao: 'Certidão', documento: 'Documento', pendencia: 'Pendência', ferias: 'Férias', cbs: 'CBS', evento: 'Compromisso' };
    function linhas(l) {
      return '<ul class="linhas">' + l.map(function (i) {
        return '<li><a href="#/' + ROTA_DA_COLECAO[i.colecao] + '"><span class="dia' + (i.atrasado ? ' ruim' : '') + '">' + dataBr(i.data).slice(0, 5) + '</span><span>' + esc(i.titulo) + '</span>' + selo(NOMES[i.tipo], '') + seloPrazo(i.data, 5) + '</a>' +
          (i.colecao === 'eventos' ? '<div class="acoes">' + acoesEscritorio('eventos', { id: i.id }) + '</div>' : '') + '</li>';
      }).join('') + '</ul>';
    }
    return cabecalho('Agenda', 'Vencimentos de guias, validades de certidões e documentos e prazos, em um calendário só.', botaoPublicar('eventos', 'Novo compromisso')) +
      (atrasados.length ? cartao('Atrasados', linhas(atrasados), 'critico') : '') +
      (Object.keys(grupos).length ? Object.keys(grupos).sort().map(function (m) {
        return cartao(MESES_LONGOS[Number(m.slice(5)) - 1] + ' de ' + m.slice(0, 4), linhas(grupos[m]));
      }).join('') : '<p class="vazio">Nenhum compromisso futuro.</p>');
  };

  PAGINAS.honorarios = function () {
    var itens = lista('honorarios').slice().sort(porData('competencia', true));
    return cabecalho('Honorários', 'Mensalidades do escritório de contabilidade.', botaoPublicar('honorarios', 'Lançar honorário')) +
      cartao('', tabela([
        { t: 'Competência', f: function (h) { return '<strong>' + mesBr(h.competencia) + '</strong>'; } },
        { t: 'Vencimento', f: function (h) { return dataBr(h.vencimento) + ' ' + (h.status === 'paga' ? '' : seloPrazo(h.vencimento)); } },
        { t: 'Valor', num: true, f: function (h) { return brl(h.valor); } },
        { t: 'Situação', f: function (h) { return h.status === 'paga' ? selo('Pago' + (h.pagaEm ? ' em ' + dataBr(h.pagaEm) : ''), 'bom') : selo('Em aberto', h.vencimento < S.hoje ? 'ruim' : ''); } },
        { t: 'Ações', f: function (h) {
          return '<div class="acoes">' + botoesArquivo('honorarios', h) +
            (h.linhaDigitavel && h.status !== 'paga' ? '<button class="bt bt-leve" data-a="copiar" data-texto="' + esc(h.linhaDigitavel) + '">Copiar código</button>' : '') +
            (h.status !== 'paga' ? '<button class="bt bt-leve" data-a="paguei" data-colecao="honorarios" data-id="' + esc(h.id) + '">Já paguei</button>' : '') +
            acoesEscritorio('honorarios', h) + '</div>';
        } }
      ], itens, 'Nenhum honorário lançado.'));
  };

  PAGINAS.empresa = function () {
    var e = S.dados.empresa;
    var linhas = N.CAMPOS_EMPRESA.filter(function (c) { return e[c.nome] !== undefined && c.nome !== 'socios'; }).map(function (c) {
      var v = c.tipo === 'opcao' ? rotulo('empresa', c.nome, e[c.nome]) : c.tipo === 'data' ? dataBr(e[c.nome]) : c.tipo === 'valor' ? brl(e[c.nome]) : e[c.nome];
      return '<dt>' + esc(c.rotulo) + '</dt><dd>' + esc(v) + '</dd>';
    }).join('');
    var socios = (e.socios || '').split('\n').filter(Boolean);
    return cabecalho('Minha empresa', 'Dados cadastrais que o escritório mantém.', ehEscritorio() ? '<button class="bt bt-principal" data-a="editar-empresa">Editar cadastro</button>' : '<button class="bt" data-a="nova-solicitacao" data-tipo="alteracao" data-assunto="Alteração nos dados da empresa">Pedir uma alteração</button>') +
      '<div class="colunas">' + cartao('Cadastro', '<dl class="ficha">' + linhas + '</dl>') +
      cartao('Sócios', socios.length ? '<ul class="linhas">' + socios.map(function (s) { return '<li><span>' + esc(s) + '</span></li>'; }).join('') + '</ul>' : '<p class="vazio">Não informado.</p>') + '</div>';
  };

  PAGINAS.acessos = function () {
    if (!ehEscritorio()) return PAGINAS.inicio();
    var nomes = {};
    S.empresas.forEach(function (e) { nomes[e.id] = e.nome; });
    return cabecalho('Empresas e acessos', 'Cadastre as empresas e diga quais e-mails entram em cada uma.',
      '<button class="bt bt-principal" data-a="nova-empresa">Nova empresa</button><button class="bt" data-a="novo-acesso">Novo acesso</button>') +
      cartao('Empresas', tabela([
        { t: 'Empresa', f: function (e) { return '<strong>' + esc(e.nome) + '</strong>'; } },
        { t: 'CNPJ', f: function (e) { return esc(e.cnpj || '—'); } },
        { t: '', f: function (e) { return '<div class="acoes"><button class="bt bt-leve" data-a="trocar-empresa" data-id="' + esc(e.id) + '">Abrir</button></div>'; } }
      ], S.empresas, 'Nenhuma empresa cadastrada. Comece pelo botão Nova empresa.')) +
      cartao('Quem pode entrar', tabela([
        { t: 'E-mail', f: function (u) { return '<strong>' + esc(u.email) + '</strong>' + (u.nome ? '<small>' + esc(u.nome) + '</small>' : ''); } },
        { t: 'Perfil', f: function (u) { return selo(u.perfil === 'escritorio' ? 'Escritório' : 'Cliente', u.perfil === 'escritorio' ? 'info' : ''); } },
        { t: 'Empresas', f: function (u) { return u.perfil === 'escritorio' ? 'Todas' : esc((u.empresas || []).map(function (id) { return nomes[id] || id; }).join(', ')); } },
        { t: 'Situação', f: function (u) { return selo(u.ativo === false ? 'Desativado' : 'Ativo', u.ativo === false ? 'ruim' : 'bom'); } },
        { t: '', f: function (u) { return '<div class="acoes"><button class="bt bt-leve" data-a="editar-acesso" data-email="' + esc(u.email) + '">Editar</button>' + (u.email === S.usuario.email ? '' : '<button class="bt bt-leve perigo" data-a="excluir-acesso" data-email="' + esc(u.email) + '">Excluir</button>') + '</div>'; } }
      ], (S.usuarios || []).slice().sort(porData('email')), 'Nenhum acesso cadastrado.')) +
      cartao('Avisos para todos os clientes <button class="bt bt-leve" data-a="novo-aviso">Novo aviso</button>', S.avisos.length ? '<ul class="linhas">' + S.avisos.map(function (a) {
        return '<li><div><strong>' + esc(a.titulo) + '</strong><small>' + dataBr(a.em.slice(0, 10)) + ' · ' + esc(a.texto) + '</small></div><div class="acoes"><button class="bt bt-leve perigo" data-a="excluir-aviso" data-id="' + esc(a.id) + '">Excluir</button></div></li>';
      }).join('') + '</ul>' : '<p class="vazio">Nenhum aviso publicado.</p>');
  };

  PAGINAS.registro = function () {
    if (!ehEscritorio()) return PAGINAS.inicio();
    return cabecalho('Registro de atividades', 'Quem entrou, o que foi publicado e o que o cliente abriu ou enviou nesta empresa.') +
      cartao('', tabela([
        { t: 'Quando', f: function (r) { return esc(horaBr(r.em)); } },
        { t: 'Quem', f: function (r) { return esc(r.email) + ' ' + selo(r.perfil === 'escritorio' ? 'Escritório' : 'Cliente', r.perfil === 'escritorio' ? 'info' : ''); } },
        { t: 'O que fez', f: function (r) { return '<strong>' + esc(r.acao) + '</strong>' + (r.detalhe ? '<small>' + esc(r.detalhe) + '</small>' : ''); } }
      ], S.registro || [], 'Nenhuma atividade registrada nesta empresa.'));
  };

  var ROTA_DA_COLECAO = { guias: 'guias', honorarios: 'honorarios', certidoes: 'certidoes', documentos: 'documentos', pendencias: 'enviar', funcionarios: 'folha', folha: 'folha', demonstrativos: 'contabil', cbsApuracoes: 'reforma', cbsRad: 'reforma', cbsPuc: 'reforma', eventos: 'agenda', faturamento: 'faturamento', envios: 'enviar', solicitacoes: 'solicitacoes' };

  function tituloDoItem(c, item) {
    if (c === 'guias') return item.tributo + ' ' + mesBr(item.competencia);
    if (c === 'certidoes') return item.nome;
    if (c === 'folha') return rotulo('folha', 'tipo', item.tipo) + ' ' + mesBr(item.competencia);
    if (c === 'demonstrativos') return rotulo('demonstrativos', 'tipo', item.tipo) + ', ' + item.periodo;
    if (c === 'documentos') return item.nome;
    if (c === 'cbsApuracoes') return mesBr(item.competencia);
    if (c === 'cbsRad') return item.documento + ', ' + item.contraparte;
    if (c === 'cbsPuc') return rotulo('cbsPuc', 'contribuicao', item.contribuicao) + ' ' + item.trimestre;
    return '';
  }
  function nomeEmpresaAtual() {
    var e = (S.dados && S.dados.empresa) || {};
    return e.nomeFantasia || e.razaoSocial || 'Empresa';
  }

  // ---------- casca: entrada, menu e desenho ----------

  var MENU = [
    ['inicio', 'Início'], ['guias', 'Impostos e guias'], ['certidoes', 'Certidões'], ['folha', 'Folha e pessoal'],
    ['faturamento', 'Faturamento'], ['contabil', 'Contábil'], ['reforma', 'Reforma tributária'], ['documentos', 'Documentos da empresa'],
    ['enviar', 'Enviar e pendências'], ['solicitacoes', 'Solicitações'], ['agenda', 'Agenda'], ['honorarios', 'Honorários'], ['empresa', 'Minha empresa']
  ];
  var MENU_ESCRITORIO = [['acessos', 'Empresas e acessos'], ['registro', 'Registro de atividades']];

  function contador(rota) {
    if (!S.dados) return 0;
    if (rota === 'guias') return lista('guias').filter(function (g) { return g.status !== 'paga'; }).length;
    if (rota === 'enviar') return lista('pendencias').filter(function (p) { return ehEscritorio() ? p.status === 'respondida' : (p.status === 'aberta' || !p.status); }).length + (ehEscritorio() ? lista('envios').filter(function (e) { return e.status !== 'conferido'; }).length : 0);
    if (rota === 'solicitacoes') return lista('solicitacoes').filter(function (s) { return ehEscritorio() ? s.status === 'aberta' : s.status === 'em_andamento'; }).length;
    return 0;
  }

  var MARCA = '<span class="marca"><svg viewBox="0 0 56 56" aria-hidden="true"><rect width="56" height="56" rx="14" fill="#0B2A6F"/><path d="M15 15 L41 41" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M13 33 L21 42 L43 14" fill="none" stroke="#FFCC1A" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Contabilidade Online<small>' + esc(CFG.escritorio || '') + '</small></span></span>';
  var FAIXA_DEMO = DEMO ? '<div class="faixa-demo">Demonstração com empresas fictícias. Nada do que você fizer aqui é enviado a alguém. <button class="link" data-a="reiniciar-demo">Recomeçar a demonstração</button></div>' : '';

  function telaEntrada() {
    var L = S.login;
    var corpo;
    if (L.etapa === 'email') {
      corpo = '<form data-f="pedir-codigo" class="form"><label>Seu e-mail<input type="email" name="email" required autocomplete="email" value="' + esc(L.email) + '" placeholder="voce@empresa.com.br"></label>' +
        '<button class="bt bt-principal grande" type="submit">Receber código de acesso</button></form>' +
        '<p class="ajuda">Você recebe por e-mail um código de 6 números. Não existe senha para decorar.</p>';
    } else {
      var dica = DEMO && window.PortalDemo.codigoDe(L.email) ? '<p class="nota">Demonstração: o código que iria por e-mail é <strong>' + esc(window.PortalDemo.codigoDe(L.email)) + '</strong>.</p>' : '';
      corpo = '<form data-f="entrar" class="form"><p>Enviamos um código para <strong>' + esc(L.email) + '</strong>, se este e-mail tiver acesso ao portal.</p>' + dica +
        '<label>Código de 6 números<input name="codigo" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" class="codigo" autofocus></label>' +
        '<button class="bt bt-principal grande" type="submit">Entrar</button>' +
        '<button class="link" type="button" data-a="voltar-email">Usar outro e-mail ou pedir novo código</button></form>';
    }
    var demo = DEMO ? '<div class="demo-entrada"><p><strong>Quer só conhecer o portal?</strong> Entre com um dos perfis de demonstração.</p>' +
      '<button class="bt bt-principal grande" data-a="demo" data-perfil="cliente">Ver como cliente</button>' +
      '<button class="bt grande" data-a="demo" data-perfil="escritorio">Ver como escritório</button></div>' : '';
    return FAIXA_DEMO + '<main class="entrada"><div class="entrada-caixa">' + MARCA + '<h1>Portal do cliente</h1><p class="sub">Guias, certidões, folha, faturamento e documentos da sua empresa, na hora.</p>' + demo + corpo + '</div></main>';
  }

  function desenhar() {
    var app = document.getElementById('app');
    if (!S.usuario) { app.innerHTML = telaEntrada(); return; }
    var itens = MENU.concat(ehEscritorio() ? MENU_ESCRITORIO : []);
    var semEmpresa = !S.dados;
    var pagina = semEmpresa
      ? (ehEscritorio() ? PAGINAS.acessos() : cabecalho('Bem-vindo', 'Seu acesso ainda não está ligado a nenhuma empresa. Fale com o escritório.'))
      : (PAGINAS[S.rota] || PAGINAS.inicio)();
    var seletor = S.empresas.length > 1
      ? '<label class="seletor"><span class="so-leitor">Empresa</span><select data-m="empresa">' + S.empresas.map(function (e) { return '<option value="' + esc(e.id) + '"' + (e.id === S.empresaId ? ' selected' : '') + '>' + esc(e.nome) + '</option>'; }).join('') + '</select></label>'
      : '<span class="empresa-unica">' + esc(S.empresas[0] ? S.empresas[0].nome : '') + '</span>';
    app.innerHTML = FAIXA_DEMO + '<div class="casca">' +
      '<header class="topo"><button class="menu-bt" data-a="menu" aria-label="Abrir o menu">☰</button>' + MARCA + seletor +
      '<div class="usuario"><span>' + esc(S.usuario.nome || S.usuario.email) + (ehEscritorio() ? ' ' + selo('Escritório', 'info') : '') + '</span><button class="link" data-a="sair">Sair</button></div></header>' +
      '<nav class="lateral" aria-label="Áreas do portal">' + itens.map(function (m, i) {
        if (semEmpresa && m[0] !== 'acessos') return '';
        var n = contador(m[0]);
        return (i === MENU.length ? '<hr>' : '') + '<a href="#/' + m[0] + '"' + (m[0] === S.rota ? ' aria-current="page"' : '') + '>' + esc(m[1]) + (n ? '<b>' + n + '</b>' : '') + '</a>';
      }).join('') + '</nav>' +
      '<main class="conteudo" id="conteudo" tabindex="-1">' + pagina + '</main></div>';
  }

  // ---------- janelas (modal) ----------

  function abrirModal(titulo, corpo, largo) {
    var m = document.getElementById('modal');
    m.innerHTML = '<div class="modal-fundo" data-a="fechar-modal"></div><div class="modal-caixa' + (largo ? ' largo' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(titulo) + '">' +
      '<div class="modal-topo"><h2>' + esc(titulo) + '</h2><button class="link" data-a="fechar-modal" aria-label="Fechar">Fechar ✕</button></div><div class="modal-corpo">' + corpo + '</div></div>';
    m.hidden = false;
    var foco = m.querySelector('input:not([type=hidden]),select,textarea');
    if (foco) foco.focus();
  }
  function fecharModal() {
    var m = document.getElementById('modal');
    m.hidden = true;
    m.innerHTML = '';
    if (fecharModal.url) { URL.revokeObjectURL(fecharModal.url); fecharModal.url = null; }
  }

  function campoHtml(c, valor) {
    var req = c.obrigatorio ? ' required' : '';
    var v = valor === undefined || valor === null ? '' : valor;
    var entrada;
    if (c.tipo === 'opcao') {
      entrada = '<select name="' + c.nome + '"' + req + '>' + (c.obrigatorio ? '' : '<option value="">—</option>') + c.opcoes.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>';
    } else if (c.tipo === 'textoLongo') {
      entrada = '<textarea name="' + c.nome + '" rows="3" maxlength="4000"' + req + '>' + esc(v) + '</textarea>';
    } else if (c.tipo === 'valor') {
      entrada = '<input name="' + c.nome + '" inputmode="decimal" placeholder="0,00"' + req + ' value="' + (v === '' ? '' : esc((v / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }))) + '">';
    } else {
      var tipo = { mes: 'month', data: 'date', inteiro: 'number' }[c.tipo] || 'text';
      entrada = '<input type="' + tipo + '" name="' + c.nome + '"' + (tipo === 'number' ? ' min="0" step="1"' : '') + (tipo === 'text' ? ' maxlength="300"' : '') + req + ' value="' + esc(v) + '">';
    }
    return '<label>' + esc(c.rotulo) + (c.obrigatorio ? '' : ' <small>(opcional)</small>') + entrada + '</label>';
  }

  /** Lê um formulário gerado por campoHtml e devolve os valores no formato do servidor. */
  function lerCampos(form, campos) {
    var item = {};
    campos.forEach(function (c) {
      var el = form.elements[c.nome];
      if (!el) return;
      var bruto = el.value.trim();
      if (bruto === '') { item[c.nome] = ''; return; }
      if (c.tipo === 'valor') {
        var limpo = bruto.replace(/[R$\s]/g, '');
        if (limpo.indexOf(',') >= 0) limpo = limpo.replace(/\./g, '').replace(',', '.');
        var n = Math.round(parseFloat(limpo) * 100);
        if (!isFinite(n)) throw new Error('Informe um valor válido em "' + c.rotulo + '".');
        item[c.nome] = n;
      } else if (c.tipo === 'inteiro') {
        item[c.nome] = parseInt(bruto, 10);
      } else {
        item[c.nome] = bruto;
      }
    });
    return item;
  }

  function formItem(colecao, item) {
    var def = N.COLECOES[colecao];
    var corpo = '<form data-f="salvar-item" data-colecao="' + colecao + '" data-id="' + esc(item ? item.id : '') + '" class="form">' +
      def.campos.map(function (c) { return campoHtml(c, item ? item[c.nome] : undefined); }).join('') +
      def.arquivos.map(function (a) {
        var atual = item && item.arquivos && item.arquivos[a[0]];
        return '<label>' + esc(a[1]) + ' <small>(' + (atual ? 'atual: ' + esc(atual.nome) + '; escolha outro para trocar' : 'opcional, até 10 MB') + ')</small><input type="file" name="arq_' + a[0] + '"></label>';
      }).join('') +
      (item ? '' : '<label class="marcar"><input type="checkbox" name="avisar" checked> Avisar o cliente por e-mail</label>') +
      '<div class="acoes"><button class="bt bt-principal" type="submit">' + (item ? 'Salvar' : 'Publicar') + '</button><button class="bt" type="button" data-a="fechar-modal">Cancelar</button></div></form>';
    abrirModal((item ? 'Editar: ' : 'Publicar: ') + def.rotulo.toLowerCase(), corpo);
  }

  function formAcesso(u) {
    u = u || { perfil: 'cliente', empresas: S.empresaId ? [S.empresaId] : [], ativo: true };
    abrirModal(u.email ? 'Editar acesso' : 'Novo acesso', '<form data-f="salvar-acesso" class="form">' +
      '<label>E-mail<input type="email" name="email" required value="' + esc(u.email || '') + '"' + (u.email ? ' readonly' : '') + '></label>' +
      '<label>Nome <small>(opcional)</small><input name="nome" maxlength="120" value="' + esc(u.nome || '') + '"></label>' +
      '<label>Perfil<select name="perfil"><option value="cliente"' + (u.perfil === 'cliente' ? ' selected' : '') + '>Cliente: vê só as empresas marcadas</option><option value="escritorio"' + (u.perfil === 'escritorio' ? ' selected' : '') + '>Escritório: vê e publica em todas</option></select></label>' +
      '<fieldset><legend>Empresas que este e-mail acessa</legend>' + (S.empresas.length ? S.empresas.map(function (e) {
        return '<label class="marcar"><input type="checkbox" name="empresas" value="' + esc(e.id) + '"' + ((u.empresas || []).indexOf(e.id) >= 0 ? ' checked' : '') + '> ' + esc(e.nome) + '</label>';
      }).join('') : '<p class="vazio">Cadastre uma empresa primeiro.</p>') + '</fieldset>' +
      '<label class="marcar"><input type="checkbox" name="ativo"' + (u.ativo === false ? '' : ' checked') + '> Acesso ativo</label>' +
      '<div class="acoes"><button class="bt bt-principal" type="submit">Salvar</button><button class="bt" type="button" data-a="fechar-modal">Cancelar</button></div></form>');
  }

  function formEmpresa(e) {
    abrirModal(e ? 'Editar cadastro' : 'Nova empresa', '<form data-f="salvar-empresa" data-id="' + (e ? esc(S.empresaId) : '') + '" class="form">' +
      N.CAMPOS_EMPRESA.map(function (c) { return campoHtml(c, e ? e[c.nome] : undefined); }).join('') +
      '<div class="acoes"><button class="bt bt-principal" type="submit">Salvar</button><button class="bt" type="button" data-a="fechar-modal">Cancelar</button></div></form>');
  }

  function formSolicitacao(d) {
    abrirModal('Nova solicitação', '<form data-f="nova-solicitacao" class="form">' +
      '<label>Tipo<select name="tipo">' + N.TIPOS_SOLICITACAO.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === d.tipo ? ' selected' : '') + '>' + esc(t[1]) + '</option>'; }).join('') + '</select></label>' +
      '<label>Assunto<input name="assunto" required maxlength="200" value="' + esc(d.assunto || '') + '"></label>' +
      '<label>Mensagem<textarea name="texto" rows="5" required maxlength="4000" placeholder="Conte o que você precisa. Quanto mais detalhes, mais rápido o escritório resolve.">' + esc(d.texto || '') + '</textarea></label>' +
      '<div class="acoes"><button class="bt bt-principal" type="submit">Enviar ao escritório</button><button class="bt" type="button" data-a="fechar-modal">Cancelar</button></div></form>');
  }

  function confirmar(texto, aoConfirmar) {
    abrirModal('Confirmar', '<p>' + esc(texto) + '</p><div class="acoes"><button class="bt bt-principal perigo-cheio" data-a="confirmar-sim">Sim, excluir</button><button class="bt" data-a="fechar-modal">Cancelar</button></div>');
    confirmar.fn = aoConfirmar;
  }

  function mostrarArquivo(arq) {
    var bytes = atob(arq.base64);
    var buf = new Uint8Array(bytes.length);
    for (var i = 0; i < bytes.length; i++) buf[i] = bytes.charCodeAt(i);
    var ext = (arq.nome.split('.').pop() || '').toLowerCase();
    var mime = ext === 'pdf' ? 'application/pdf' : ['png', 'jpg', 'jpeg'].indexOf(ext) >= 0 ? 'image/' + (ext === 'jpg' ? 'jpeg' : ext) : 'application/octet-stream';
    var url = URL.createObjectURL(new Blob([buf], { type: mime }));
    var visor = mime === 'application/pdf' ? '<iframe class="visor" src="' + url + '" title="' + esc(arq.nome) + '"></iframe>'
      : mime.indexOf('image/') === 0 ? '<img class="visor-img" src="' + url + '" alt="' + esc(arq.nome) + '">'
      : '<p>Este tipo de arquivo não abre na tela. Use o botão para baixar.</p>';
    abrirModal(arq.nome, '<div class="acoes"><a class="bt bt-principal" href="' + url + '" download="' + esc(arq.nome) + '">Baixar</a><a class="bt" href="' + url + '" target="_blank" rel="noopener">Abrir em outra aba</a></div>' + visor, true);
    fecharModal.url = url;
  }

  // ---------- cliques ----------

  var ACOES = {
    'menu': function () { document.body.classList.toggle('menu-aberto'); },
    'sair': function () { api('sair').catch(function () {}); encerrar(); },
    'fechar-modal': fecharModal,
    'filtro': function (d) { S.filtro[d.grupo] = d.valor; desenhar(); },
    'voltar-email': function () { S.login.etapa = 'email'; desenhar(); },
    'demo': function (d) {
      var r = window.PortalDemo.entrarComo(d.perfil);
      if (!r.ok) return avisar(r.erro.mensagem, true);
      aposEntrar(r.dados.token);
    },
    'reiniciar-demo': function () { window.PortalDemo.reiniciar(); encerrar(); avisar('Demonstração recomeçada.'); },
    'abrir': function (d, el) {
      el.disabled = true;
      comErro(api('arquivo', { empresaId: S.empresaId, arquivoId: d.id })).then(function (arq) {
        mostrarArquivo(arq);
        return carregarEmpresa().then(desenhar); // atualiza o selo "novo" por trás da janela
      }).catch(function () {}).then(function () { el.disabled = false; });
    },
    'copiar': function (d) {
      var ok = function () { avisar('Código copiado. Cole no aplicativo do seu banco.'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(d.texto).then(ok, function () { abrirModal('Copie o código', '<p class="codigo-copia">' + esc(d.texto) + '</p>'); });
      else abrirModal('Copie o código', '<p class="codigo-copia">' + esc(d.texto) + '</p>');
    },
    'paguei': function (d) {
      abrirModal('Informar pagamento', '<form data-f="paguei" data-colecao="' + d.colecao + '" data-id="' + esc(d.id) + '" class="form">' +
        '<label>Data do pagamento<input type="date" name="pagaEm" required value="' + S.hoje + '" max="' + S.hoje + '"></label>' +
        '<label>Comprovante <small>(opcional, até 10 MB)</small><input type="file" name="arquivo" accept=".pdf,.png,.jpg,.jpeg"></label>' +
        '<div class="acoes"><button class="bt bt-principal" type="submit">Confirmar pagamento</button><button class="bt" type="button" data-a="fechar-modal">Cancelar</button></div></form>');
    },
    'responder-pendencia': function (d) {
      var p = lista('pendencias').filter(function (x) { return x.id === d.id; })[0];
      if (!p) return;
      abrirModal('Responder ao escritório', '<form data-f="responder-pendencia" data-id="' + esc(p.id) + '" class="form"><p><strong>' + esc(p.titulo) + '</strong>' + (p.descricao ? '<br>' + esc(p.descricao) : '') + '</p>' +
        '<label>Sua resposta<textarea name="resposta" rows="3" maxlength="4000"></textarea></label>' +
        '<label>Anexo <small>(opcional, até 10 MB)</small><input type="file" name="arquivo"></label>' +
        '<div class="acoes"><button class="bt bt-principal" type="submit">Enviar resposta</button><button class="bt" type="button" data-a="fechar-modal">Cancelar</button></div></form>');
    },
    'nova-solicitacao': function (d) { formSolicitacao(d); },
    'abrir-conversa': function (d) { S.aberto[d.id] = !S.aberto[d.id]; desenhar(); },
    'novo': function (d) { formItem(d.colecao, null); },
    'editar': function (d) {
      var item = lista(d.colecao).filter(function (x) { return x.id === d.id; })[0];
      if (item) formItem(d.colecao, item);
    },
    'excluir': function (d) {
      confirmar('Excluir este item? O cliente deixa de ver na hora.', function () {
        return api('excluirItem', { empresaId: S.empresaId, colecao: d.colecao, id: d.id });
      });
    },
    'confirmar-sim': function () {
      var fn = confirmar.fn;
      confirmar.fn = null;
      if (!fn) return;
      comErro(fn()).then(function () { fecharModal(); avisar('Excluído.'); return S.rota === 'acessos' ? iniciarSessao().then(desenhar) : recarregar(); }).catch(function () {});
    },
    'marcar': function (d) {
      comErro(api('salvarItem', { empresaId: S.empresaId, colecao: d.colecao, item: { id: d.id, status: d.status } })).then(function () { avisar('Atualizado.'); return recarregar(); }).catch(function () {});
    },
    'editar-empresa': function () { formEmpresa(S.dados.empresa); },
    'nova-empresa': function () { formEmpresa(null); },
    'novo-acesso': function () { formAcesso(null); },
    'editar-acesso': function (d) { formAcesso((S.usuarios || []).filter(function (u) { return u.email === d.email; })[0]); },
    'excluir-acesso': function (d) { confirmar('Excluir o acesso de ' + d.email + '?', function () { return api('excluirUsuario', { email: d.email }); }); },
    'trocar-empresa': function (d) { S.empresaId = d.id; S.rota = 'inicio'; if (!GAS) history.replaceState(null, '', '#/inicio'); recarregar(); },
    'novo-aviso': function () {
      abrirModal('Novo aviso para todos os clientes', '<form data-f="salvar-aviso" class="form"><label>Título<input name="titulo" required maxlength="150"></label><label>Texto<textarea name="texto" rows="4" maxlength="2000"></textarea></label>' +
        '<div class="acoes"><button class="bt bt-principal" type="submit">Publicar aviso</button><button class="bt" type="button" data-a="fechar-modal">Cancelar</button></div></form>');
    },
    'excluir-aviso': function (d) { confirmar('Excluir este aviso?', function () { return api('excluirAviso', { id: d.id }); }); }
  };

  // ---------- formulários ----------

  function aposEntrar(token) {
    S.token = token;
    guarda.setItem('portal.token', token);
    S.rota = 'inicio';
    if (!GAS && location.hash !== '#/inicio') history.replaceState(null, '', '#/inicio');
    return comErro(iniciarSessao()).then(desenhar);
  }

  var FORMS = {
    'pedir-codigo': function (f) {
      var email = f.elements.email.value.trim();
      return api('solicitarCodigo', { email: email }).then(function () { S.login = { etapa: 'codigo', email: email }; desenhar(); });
    },
    'entrar': function (f) {
      return api('entrar', { email: S.login.email, codigo: f.elements.codigo.value }).then(function (d) { return aposEntrar(d.token); });
    },
    'enviar': function (f) {
      return lerArquivo(f.elements.arquivo).then(function (arq) {
        return api('enviarDocumento', { empresaId: S.empresaId, arquivo: arq, item: { descricao: f.elements.descricao.value, categoria: f.elements.categoria.value, competencia: f.elements.competencia.value } });
      }).then(function () { avisar('Documento enviado. O escritório já foi avisado.'); return recarregar(); });
    },
    'paguei': function (f) {
      return lerArquivo(f.elements.arquivo).then(function (arq) {
        return api('informarPagamento', { empresaId: S.empresaId, colecao: f.dataset.colecao, id: f.dataset.id, pagaEm: f.elements.pagaEm.value, arquivo: arq || undefined });
      }).then(function () { fecharModal(); avisar('Pagamento registrado.'); return recarregar(); });
    },
    'responder-pendencia': function (f) {
      return lerArquivo(f.elements.arquivo).then(function (arq) {
        return api('responderPendencia', { empresaId: S.empresaId, id: f.dataset.id, resposta: f.elements.resposta.value, arquivo: arq || undefined });
      }).then(function () { fecharModal(); avisar('Resposta enviada ao escritório.'); return recarregar(); });
    },
    'nova-solicitacao': function (f) {
      return api('abrirSolicitacao', { empresaId: S.empresaId, tipo: f.elements.tipo.value, assunto: f.elements.assunto.value, texto: f.elements.texto.value }).then(function (d) {
        fecharModal(); S.aberto[d.item.id] = true; avisar('Solicitação enviada.');
        S.rota = 'solicitacoes';
        if (!GAS) history.replaceState(null, '', '#/solicitacoes');
        return recarregar();
      });
    },
    'responder-solicitacao': function (f) {
      return api('responderSolicitacao', { empresaId: S.empresaId, id: f.dataset.id, texto: f.elements.texto.value, status: f.elements.status ? f.elements.status.value : undefined }).then(function () { avisar('Mensagem enviada.'); return recarregar(); });
    },
    'salvar-item': function (f) {
      var def = N.COLECOES[f.dataset.colecao];
      var item = lerCampos(f, def.campos);
      if (f.dataset.id) item.id = f.dataset.id;
      return Promise.all(def.arquivos.map(function (a) { return lerArquivo(f.elements['arq_' + a[0]]); })).then(function (lidos) {
        var arquivos = {};
        def.arquivos.forEach(function (a, i) { if (lidos[i]) arquivos[a[0]] = lidos[i]; });
        return api('salvarItem', { empresaId: S.empresaId, colecao: f.dataset.colecao, item: item, arquivos: arquivos, avisar: !!(f.elements.avisar && f.elements.avisar.checked) });
      }).then(function () { fecharModal(); avisar(f.dataset.id ? 'Salvo.' : 'Publicado. O cliente já consegue ver.'); return recarregar(); });
    },
    'salvar-empresa': function (f) {
      var empresa = lerCampos(f, N.CAMPOS_EMPRESA);
      if (f.dataset.id) empresa.id = f.dataset.id;
      return api('salvarEmpresa', { empresa: empresa }).then(function (d) {
        fecharModal(); avisar('Cadastro salvo.');
        guarda.setItem('portal.empresa', d.empresa.id);
        if (!f.dataset.id) { S.rota = 'empresa'; if (!GAS) history.replaceState(null, '', '#/empresa'); }
        return iniciarSessao().then(desenhar);
      });
    },
    'salvar-acesso': function (f) {
      var empresas = Array.prototype.filter.call(f.querySelectorAll('input[name=empresas]'), function (c) { return c.checked; }).map(function (c) { return c.value; });
      return api('salvarUsuario', { usuario: { email: f.elements.email.value, nome: f.elements.nome.value, perfil: f.elements.perfil.value, empresas: empresas, ativo: f.elements.ativo.checked } })
        .then(function () { fecharModal(); avisar('Acesso salvo.'); return prepararRota().then(desenhar); });
    },
    'salvar-aviso': function (f) {
      return api('salvarAviso', { aviso: { titulo: f.elements.titulo.value, texto: f.elements.texto.value } }).then(function (d) { S.avisos = d.avisos; fecharModal(); avisar('Aviso publicado.'); desenhar(); });
    }
  };

  // ---------- ligação com a página ----------

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-a]');
    if (!el) {
      var elo = ev.target.closest('a[href^="#/"]');
      if (elo) { ev.preventDefault(); navegar(elo.getAttribute('href').slice(2)); }
      return;
    }
    var acao = ACOES[el.dataset.a];
    if (acao) { ev.preventDefault(); acao(el.dataset, el); }
  });

  document.addEventListener('submit', function (ev) {
    var f = ev.target;
    var tratador = FORMS[f.dataset.f];
    if (!tratador) return;
    ev.preventDefault();
    var bt = f.querySelector('button[type=submit]');
    if (bt) { bt.disabled = true; bt.dataset.texto = bt.textContent; bt.textContent = 'Aguarde…'; }
    var promessa;
    try { promessa = tratador(f); } catch (e) { promessa = Promise.reject(e); }
    Promise.resolve(promessa).catch(function (e) { avisar(e.message || 'Não foi possível concluir.', true); }).then(function () {
      if (bt && document.body.contains(bt)) { bt.disabled = false; bt.textContent = bt.dataset.texto; }
    });
  });

  document.addEventListener('change', function (ev) {
    if (ev.target.dataset && ev.target.dataset.m === 'empresa') {
      S.empresaId = ev.target.value;
      S.aberto = {};
      recarregar();
    }
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && !document.getElementById('modal').hidden) fecharModal();
  });

  /** Vai para uma área. No painel do Apps Script o endereço não muda; fora dele, usa o # do endereço. */
  function navegar(rota) {
    if (!GAS && location.hash !== '#/' + rota) { location.hash = '#/' + rota; return; }
    mostrarRota(rota);
  }
  function aoMudarRota() { mostrarRota((location.hash || '').replace(/^#\/?/, '') || 'inicio'); }
  function mostrarRota(rota) {
    if (!PAGINAS[rota]) rota = 'inicio';
    S.rota = rota;
    document.body.classList.remove('menu-aberto');
    if (!S.usuario) return;
    comErro(prepararRota()).then(function () {
      desenhar();
      window.scrollTo(0, 0);
    }).catch(function () {});
  }
  window.addEventListener('hashchange', aoMudarRota);

  // início
  S.rota = GAS ? 'inicio' : (location.hash || '').replace(/^#\/?/, '') || 'inicio';
  if (!PAGINAS[S.rota]) S.rota = 'inicio';
  S.token = guarda.getItem('portal.token');
  if (S.token) {
    iniciarSessao().then(desenhar, function () { S.token = null; guarda.removeItem('portal.token'); desenhar(); });
  } else {
    desenhar();
  }
})();
