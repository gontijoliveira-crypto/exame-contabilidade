// Testes do núcleo do portal. Rodar com: cd portal && npm test
// Todos os dados aqui são fictícios.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const Nucleo = require('../apps-script/Nucleo.js');

function ambiente(extra = {}) {
  const dados = new Map();
  const kv = new Map();
  const arquivos = new Map();
  const emails = [];
  const amb = {
    relogio: Date.parse('2026-12-12T15:00:00Z'),
    emails,
    arquivosSalvos: arquivos,
    config: { adminInicial: 'contador@escritorio.exemplo', emailEscritorio: 'avisos@escritorio.exemplo' },
    agora: () => amb.relogio,
    aleatorio: (n) => crypto.randomBytes(n).toString('hex'),
    hash: (s) => crypto.createHash('sha256').update(s).digest('hex'),
    trava: (fn) => fn(),
    email: (para, assunto, corpo) => emails.push({ para, assunto, corpo }),
    dados: {
      ler: (k) => (dados.has(k) ? JSON.parse(dados.get(k)) : null),
      gravar: (k, v) => dados.set(k, JSON.stringify(v)),
    },
    kv: {
      obter: (k) => {
        const e = kv.get(k);
        if (!e) return null;
        if (e.expira < amb.relogio) { kv.delete(k); return null; }
        return JSON.parse(e.valor);
      },
      definir: (k, v, ttl) => kv.set(k, { valor: JSON.stringify(v), expira: amb.relogio + ttl * 1000 }),
      remover: (k) => kv.delete(k),
    },
    arquivos: {
      salvar: (empresaId, pasta, nome, mime, base64) => {
        const id = 'arq' + (arquivos.size + 1);
        arquivos.set(id, { empresaId, pasta, nome, mime, base64 });
        return id;
      },
      ler: (id) => ({ mime: arquivos.get(id).mime, base64: arquivos.get(id).base64 }),
    },
    ...extra,
  };
  return amb;
}

const PDF = { nome: 'guia.pdf', mime: 'application/pdf', base64: Buffer.from('%PDF-1.4 teste').toString('base64') };

function ultimoCodigo(amb, email) {
  const msgs = amb.emails.filter((m) => m.para === email && /código de acesso é/.test(m.corpo));
  return msgs[msgs.length - 1].corpo.match(/é (\d{6})/)[1];
}

function entrar(api, amb, email) {
  assert.equal(api.executar({ acao: 'solicitarCodigo', email }).ok, true);
  const r = api.executar({ acao: 'entrar', email, codigo: ultimoCodigo(amb, email) });
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.dados.token;
}

/** Monta um escritório com duas empresas e um cliente em cada. */
function cenario() {
  const amb = ambiente();
  const api = Nucleo.criar(amb);
  const escritorio = entrar(api, amb, 'contador@escritorio.exemplo');
  const a = api.executar({ acao: 'salvarEmpresa', token: escritorio, empresa: { razaoSocial: 'Padaria Aurora Ltda' } }).dados.empresa.id;
  const b = api.executar({ acao: 'salvarEmpresa', token: escritorio, empresa: { razaoSocial: 'Transportes Serra Azul Ltda' } }).dados.empresa.id;
  for (const [email, emp] of [['ana@aurora.exemplo', a], ['beto@serraazul.exemplo', b]]) {
    const r = api.executar({ acao: 'salvarUsuario', token: escritorio, usuario: { email, nome: email.split('@')[0], perfil: 'cliente', empresas: [emp] } });
    assert.equal(r.ok, true);
  }
  const ana = entrar(api, amb, 'ana@aurora.exemplo');
  const beto = entrar(api, amb, 'beto@serraazul.exemplo');
  return { amb, api, escritorio, ana, beto, a, b };
}

function publicarGuia(c, empresaId, extra = {}) {
  const r = c.api.executar({
    acao: 'salvarItem', token: c.escritorio, empresaId, colecao: 'guias',
    item: { tributo: 'DAS', competencia: '2026-11', vencimento: '2026-12-21', valor: 123456, ...extra },
    arquivos: { guia: PDF },
  });
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.dados.item;
}

test('entrada: o primeiro acesso do escritório usa o e-mail configurado', () => {
  const amb = ambiente();
  const api = Nucleo.criar(amb);
  const token = entrar(api, amb, 'contador@escritorio.exemplo');
  const s = api.executar({ acao: 'sessao', token });
  assert.equal(s.dados.usuario.perfil, 'escritorio');
});

test('entrada: e-mail desconhecido recebe a mesma resposta e nenhum e-mail', () => {
  const amb = ambiente();
  const api = Nucleo.criar(amb);
  const r = api.executar({ acao: 'solicitarCodigo', email: 'ninguem@fora.exemplo' });
  assert.deepEqual(r, { ok: true, dados: { enviado: true } });
  assert.equal(amb.emails.length, 0);
  assert.equal(api.executar({ acao: 'entrar', email: 'ninguem@fora.exemplo', codigo: '123456' }).erro.codigo, 'codigo_invalido');
});

test('entrada: o código só vale uma vez e vence em 10 minutos', () => {
  const amb = ambiente();
  const api = Nucleo.criar(amb);
  const email = 'contador@escritorio.exemplo';
  api.executar({ acao: 'solicitarCodigo', email });
  const codigo = ultimoCodigo(amb, email);
  assert.equal(api.executar({ acao: 'entrar', email, codigo }).ok, true);
  assert.equal(api.executar({ acao: 'entrar', email, codigo }).ok, false);

  api.executar({ acao: 'solicitarCodigo', email });
  const outro = ultimoCodigo(amb, email);
  amb.relogio += 11 * 60 * 1000;
  assert.equal(api.executar({ acao: 'entrar', email, codigo: outro }).erro.codigo, 'codigo_invalido');
});

test('entrada: cinco códigos errados bloqueiam o e-mail, mesmo com o código certo depois', () => {
  const amb = ambiente();
  const api = Nucleo.criar(amb);
  const email = 'contador@escritorio.exemplo';
  api.executar({ acao: 'solicitarCodigo', email });
  const certo = ultimoCodigo(amb, email);
  const errado = certo === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal(api.executar({ acao: 'entrar', email, codigo: errado }).ok, false);
  assert.equal(api.executar({ acao: 'entrar', email, codigo: certo }).erro.codigo, 'bloqueado');
  amb.relogio += 16 * 60 * 1000;
  assert.equal(api.executar({ acao: 'entrar', email, codigo: certo }).erro.codigo, 'codigo_invalido');
});

test('entrada: limita os pedidos de código por e-mail', () => {
  const amb = ambiente();
  const api = Nucleo.criar(amb);
  const email = 'contador@escritorio.exemplo';
  for (let i = 0; i < 5; i++) assert.equal(api.executar({ acao: 'solicitarCodigo', email }).ok, true);
  assert.equal(api.executar({ acao: 'solicitarCodigo', email }).erro.codigo, 'muitas_tentativas');
});

test('sessão: sem token, com token inventado ou depois de sair, nada é entregue', () => {
  const c = cenario();
  assert.equal(c.api.executar({ acao: 'painel', empresaId: c.a }).erro.codigo, 'sessao');
  assert.equal(c.api.executar({ acao: 'painel', empresaId: c.a, token: 'x'.repeat(64) }).erro.codigo, 'sessao');
  c.api.executar({ acao: 'sair', token: c.ana });
  assert.equal(c.api.executar({ acao: 'painel', empresaId: c.a, token: c.ana }).erro.codigo, 'sessao');
});

test('sessão: vence em 30 dias', () => {
  const c = cenario();
  c.amb.relogio += 31 * 86400 * 1000;
  assert.equal(c.api.executar({ acao: 'sessao', token: c.ana }).erro.codigo, 'sessao');
});

test('sessão: acesso desativado pelo escritório para de funcionar na hora', () => {
  const c = cenario();
  c.api.executar({ acao: 'salvarUsuario', token: c.escritorio, usuario: { email: 'ana@aurora.exemplo', perfil: 'cliente', empresas: [c.a], ativo: false } });
  assert.equal(c.api.executar({ acao: 'painel', empresaId: c.a, token: c.ana }).erro.codigo, 'sessao');
});

test('separação: o cliente só enxerga a própria empresa', () => {
  const c = cenario();
  publicarGuia(c, c.a);
  publicarGuia(c, c.b, { tributo: 'DARF CBS' });
  const meu = c.api.executar({ acao: 'painel', token: c.ana, empresaId: c.a });
  assert.equal(meu.dados.dados.guias.length, 1);
  assert.equal(c.api.executar({ acao: 'sessao', token: c.ana }).dados.empresas.length, 1);
  for (const empresaId of [c.b, 'nao-existe', '../usuarios', '', null, { $ne: 1 }]) {
    assert.equal(c.api.executar({ acao: 'painel', token: c.ana, empresaId }).erro.codigo, 'sem_permissao');
  }
});

test('separação: arquivo de outra empresa não é entregue, nem pelo id certo', () => {
  const c = cenario();
  const guiaB = publicarGuia(c, c.b);
  const idB = guiaB.arquivos.guia.id;
  assert.equal(c.api.executar({ acao: 'arquivo', token: c.ana, empresaId: c.b, arquivoId: idB }).erro.codigo, 'sem_permissao');
  // Tentativa de pedir o arquivo da empresa B dizendo que é da empresa A.
  assert.equal(c.api.executar({ acao: 'arquivo', token: c.ana, empresaId: c.a, arquivoId: idB }).erro.codigo, 'nao_encontrado');
  assert.equal(c.api.executar({ acao: 'arquivo', token: c.beto, empresaId: c.b, arquivoId: idB }).ok, true);
});

test('separação: cliente não executa ações do escritório', () => {
  const c = cenario();
  const guia = publicarGuia(c, c.a);
  const tentativas = [
    { acao: 'salvarItem', empresaId: c.a, colecao: 'guias', item: { tributo: 'X', competencia: '2026-11', vencimento: '2026-12-20', valor: 1 } },
    { acao: 'excluirItem', empresaId: c.a, colecao: 'guias', id: guia.id },
    { acao: 'salvarEmpresa', empresa: { razaoSocial: 'Outra' } },
    { acao: 'listarUsuarios' },
    { acao: 'salvarUsuario', usuario: { email: 'ana@aurora.exemplo', perfil: 'escritorio' } },
    { acao: 'excluirUsuario', email: 'beto@serraazul.exemplo' },
    { acao: 'salvarAviso', aviso: { titulo: 'x' } },
    { acao: 'registro' },
  ];
  for (const t of tentativas) {
    assert.equal(c.api.executar({ ...t, token: c.ana }).erro.codigo, 'sem_permissao', t.acao);
  }
});

test('guias: o escritório publica, o cliente baixa e informa o pagamento', () => {
  const c = cenario();
  const guia = publicarGuia(c, c.a);
  assert.equal(guia.status, undefined);
  const arq = c.api.executar({ acao: 'arquivo', token: c.ana, empresaId: c.a, arquivoId: guia.arquivos.guia.id });
  assert.equal(arq.dados.nome, 'guia.pdf');
  assert.equal(arq.dados.base64, PDF.base64);
  let visto = c.api.executar({ acao: 'painel', token: c.escritorio, empresaId: c.a }).dados.dados.guias[0];
  assert.equal(visto.vistoPor, 'ana@aurora.exemplo');

  const pago = c.api.executar({ acao: 'informarPagamento', token: c.ana, empresaId: c.a, id: guia.id, arquivo: { ...PDF, nome: 'comprovante.pdf' } });
  assert.equal(pago.dados.item.status, 'paga');
  assert.equal(pago.dados.item.pagaEm, '2026-12-12');
  assert.ok(pago.dados.item.arquivos.comprovante.id);
  assert.ok(c.amb.emails.some((m) => m.para === 'avisos@escritorio.exemplo' && /informou o pagamento/.test(m.corpo)));
});

test('guias: publicar com aviso manda e-mail só aos clientes daquela empresa, sem valores', () => {
  const c = cenario();
  c.amb.emails.length = 0;
  c.api.executar({
    acao: 'salvarItem', token: c.escritorio, empresaId: c.a, colecao: 'guias', avisar: true,
    item: { tributo: 'DAS', competencia: '2026-11', vencimento: '2026-12-21', valor: 987654 },
  });
  assert.deepEqual(c.amb.emails.map((m) => m.para), ['ana@aurora.exemplo']);
  assert.doesNotMatch(c.amb.emails[0].corpo, /9876|987654/);
});

test('validação: recusa campos obrigatórios vazios, datas e valores inválidos, e ignora campos extras', () => {
  const c = cenario();
  const base = { tributo: 'DAS', competencia: '2026-11', vencimento: '2026-12-21', valor: 100 };
  const salvar = (item) => c.api.executar({ acao: 'salvarItem', token: c.escritorio, empresaId: c.a, colecao: 'guias', item });
  assert.equal(salvar({ ...base, tributo: '' }).erro.codigo, 'campo_obrigatorio');
  assert.equal(salvar({ ...base, vencimento: '2026-02-30' }).erro.codigo, 'campo_invalido');
  assert.equal(salvar({ ...base, competencia: '2026-13' }).erro.codigo, 'campo_invalido');
  assert.equal(salvar({ ...base, valor: 10.5 }).erro.codigo, 'campo_invalido');
  assert.equal(salvar({ ...base, valor: -1 }).erro.codigo, 'campo_invalido');
  assert.equal(salvar({ ...base, status: 'cancelada' }).erro.codigo, 'campo_invalido');
  const ok = salvar({ ...base, vistoEm: 'forjado', __proto__: { x: 1 }, qualquer: 'coisa' });
  assert.equal(ok.ok, true);
  assert.equal(ok.dados.item.vistoEm, undefined);
  assert.equal(ok.dados.item.qualquer, undefined);
  assert.equal(c.api.executar({ acao: 'salvarItem', token: c.escritorio, empresaId: c.a, colecao: 'constructor', item: {} }).erro.codigo, 'campo_invalido');
});

test('validação: edição mantém os campos que não vieram', () => {
  const c = cenario();
  const guia = publicarGuia(c, c.a, { linhaDigitavel: '0001 0002' });
  const r = c.api.executar({ acao: 'salvarItem', token: c.escritorio, empresaId: c.a, colecao: 'guias', item: { id: guia.id, status: 'paga' } });
  assert.equal(r.dados.item.status, 'paga');
  assert.equal(r.dados.item.tributo, 'DAS');
  assert.equal(r.dados.item.linhaDigitavel, '0001 0002');
  assert.ok(r.dados.item.arquivos.guia.id);
});

test('arquivos: recusa extensão não aceita, conteúdo que não é base64 e arquivo grande', () => {
  const c = cenario();
  const enviar = (arquivo) => c.api.executar({ acao: 'enviarDocumento', token: c.ana, empresaId: c.a, item: { descricao: 'Extrato' }, arquivo });
  assert.equal(enviar({ ...PDF, nome: 'virus.exe' }).erro.codigo, 'arquivo_invalido');
  assert.equal(enviar({ ...PDF, nome: 'pagina.html' }).erro.codigo, 'arquivo_invalido');
  assert.equal(enviar({ ...PDF, base64: '<script>' }).erro.codigo, 'arquivo_invalido');
  assert.equal(enviar({ ...PDF, base64: 'A'.repeat(Nucleo.LIMITES.arquivoBase64Max + 4) }).erro.codigo, 'arquivo_grande');
  assert.equal(enviar(undefined).erro.codigo, 'campo_obrigatorio');
  const ok = enviar({ ...PDF, nome: '../../extrato:nov.pdf' });
  assert.equal(ok.ok, true);
  assert.equal(ok.dados.item.arquivos.arquivo.nome, '.._.._extrato_nov.pdf');
});

test('envios: o cliente envia, não escolhe a situação, e o escritório confere', () => {
  const c = cenario();
  const r = c.api.executar({ acao: 'enviarDocumento', token: c.ana, empresaId: c.a, item: { descricao: 'Extrato de novembro', categoria: 'extrato', competencia: '2026-11', status: 'conferido' }, arquivo: PDF });
  assert.equal(r.dados.item.status, 'recebido');
  assert.equal(r.dados.item.enviadoPor, 'ana@aurora.exemplo');
  const conf = c.api.executar({ acao: 'salvarItem', token: c.escritorio, empresaId: c.a, colecao: 'envios', item: { id: r.dados.item.id, status: 'conferido' } });
  assert.equal(conf.dados.item.status, 'conferido');
  assert.equal(conf.dados.item.descricao, 'Extrato de novembro');
});

test('pendências: o escritório cria, o cliente responde com anexo', () => {
  const c = cenario();
  const p = c.api.executar({ acao: 'salvarItem', token: c.escritorio, empresaId: c.a, colecao: 'pendencias', item: { titulo: 'Enviar extrato de novembro', prazo: '2026-12-15' } }).dados.item;
  assert.equal(c.api.executar({ acao: 'responderPendencia', token: c.ana, empresaId: c.a, id: p.id }).erro.codigo, 'campo_obrigatorio');
  const r = c.api.executar({ acao: 'responderPendencia', token: c.ana, empresaId: c.a, id: p.id, resposta: 'Segue em anexo.', arquivo: PDF });
  assert.equal(r.dados.item.status, 'respondida');
  const idArq = r.dados.item.arquivos.resposta.id;
  assert.equal(c.api.executar({ acao: 'arquivo', token: c.escritorio, empresaId: c.a, arquivoId: idArq }).ok, true);
  assert.equal(c.api.executar({ acao: 'responderPendencia', token: c.beto, empresaId: c.a, id: p.id, resposta: 'x' }).erro.codigo, 'sem_permissao');
});

test('solicitações: conversa entre cliente e escritório muda a situação', () => {
  const c = cenario();
  const s = c.api.executar({ acao: 'abrirSolicitacao', token: c.ana, empresaId: c.a, tipo: 'admissao', assunto: 'Admitir atendente', texto: 'Começa dia 2.' }).dados.item;
  assert.equal(s.status, 'aberta');
  let r = c.api.executar({ acao: 'responderSolicitacao', token: c.escritorio, empresaId: c.a, id: s.id, texto: 'Envie os documentos.' });
  assert.equal(r.dados.item.status, 'em_andamento');
  r = c.api.executar({ acao: 'responderSolicitacao', token: c.escritorio, empresaId: c.a, id: s.id, texto: 'Feito.', status: 'concluida' });
  assert.equal(r.dados.item.status, 'concluida');
  r = c.api.executar({ acao: 'responderSolicitacao', token: c.ana, empresaId: c.a, id: s.id, texto: 'Faltou o contrato.', status: 'concluida' });
  assert.equal(r.dados.item.status, 'aberta');
  assert.equal(r.dados.item.mensagens.length, 4);
  assert.equal(c.api.executar({ acao: 'abrirSolicitacao', token: c.ana, empresaId: c.b, assunto: 'x', texto: 'y' }).erro.codigo, 'sem_permissao');
});

test('reforma: apuração da CBS aceita ajuste negativo; RAD e PUC são gravados', () => {
  const c = cenario();
  const salvar = (colecao, item) => c.api.executar({ acao: 'salvarItem', token: c.escritorio, empresaId: c.b, colecao, item });
  const ap = salvar('cbsApuracoes', { competencia: '2027-01', situacao: 'apresentada', debitos: 500000, creditosApropriados: 200000, creditosPendentes: 80000, ajustes: -15000, saldoPagar: 285000, limiteAjuste: '2027-02-26' });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  assert.equal(ap.dados.item.ajustes, -15000);
  assert.equal(salvar('cbsRad', { papel: 'adquirente', contraparte: 'Fornecedor Fictício Ltda', documento: 'NF-e 1234', valorCbs: 80000, situacao: 'pendente' }).ok, true);
  assert.equal(salvar('cbsPuc', { contribuicao: 'cofins', trimestre: '1º trimestre de 2027', situacao: 'protocolado', valorPedido: 300000 }).ok, true);
  assert.equal(salvar('cbsPuc', { contribuicao: 'icms', trimestre: 'x', situacao: 'protocolado' }).erro.codigo, 'campo_invalido');
  const visto = c.api.executar({ acao: 'painel', token: c.beto, empresaId: c.b }).dados.dados;
  assert.equal(visto.cbsApuracoes.length + visto.cbsRad.length + visto.cbsPuc.length, 3);
});

test('acessos: cliente precisa de empresa, e o escritório não remove o próprio acesso', () => {
  const c = cenario();
  const salvar = (usuario) => c.api.executar({ acao: 'salvarUsuario', token: c.escritorio, usuario });
  assert.equal(salvar({ email: 'novo@cliente.exemplo', perfil: 'cliente', empresas: [] }).erro.codigo, 'campo_obrigatorio');
  assert.equal(salvar({ email: 'novo@cliente.exemplo', perfil: 'cliente', empresas: ['nao-existe'] }).erro.codigo, 'campo_obrigatorio');
  assert.equal(salvar({ email: 'sem-arroba', perfil: 'cliente', empresas: [c.a] }).erro.codigo, 'email_invalido');
  assert.equal(salvar({ email: 'contador@escritorio.exemplo', perfil: 'cliente', empresas: [c.a] }).erro.codigo, 'sem_permissao');
  assert.equal(c.api.executar({ acao: 'excluirUsuario', token: c.escritorio, email: 'contador@escritorio.exemplo' }).erro.codigo, 'sem_permissao');
  // Um mesmo e-mail pode acessar duas empresas (caso das holdings).
  assert.equal(salvar({ email: 'ana@aurora.exemplo', perfil: 'cliente', empresas: [c.a, c.b] }).ok, true);
  assert.equal(c.api.executar({ acao: 'painel', token: c.ana, empresaId: c.b }).ok, true);
});

test('acessos: depois que existe escritório cadastrado, o e-mail inicial não é mais atalho', () => {
  const c = cenario();
  c.api.executar({ acao: 'salvarUsuario', token: c.escritorio, usuario: { email: 'socia@escritorio.exemplo', perfil: 'escritorio' } });
  const socia = entrar(c.api, c.amb, 'socia@escritorio.exemplo');
  c.api.executar({ acao: 'excluirUsuario', token: socia, email: 'contador@escritorio.exemplo' });
  c.amb.emails.length = 0;
  c.api.executar({ acao: 'solicitarCodigo', email: 'contador@escritorio.exemplo' });
  assert.equal(c.amb.emails.length, 0);
  assert.equal(c.api.executar({ acao: 'sessao', token: c.escritorio }).erro.codigo, 'sessao');
});

test('registro: guarda quem fez o quê e só o escritório lê', () => {
  const c = cenario();
  const guia = publicarGuia(c, c.a);
  c.api.executar({ acao: 'arquivo', token: c.ana, empresaId: c.a, arquivoId: guia.arquivos.guia.id });
  const reg = c.api.executar({ acao: 'registro', token: c.escritorio, empresaId: c.a }).dados.registro;
  assert.ok(reg.some((r) => r.acao === 'baixou arquivo' && r.email === 'ana@aurora.exemplo'));
  assert.ok(reg.every((r) => r.empresaId === c.a));
});

test('agenda: junta vencimentos, validades e prazos em ordem, sem o que já foi pago', () => {
  const agenda = Nucleo.montarAgenda({
    guias: [
      { id: 'g1', tributo: 'DAS', vencimento: '2026-12-21', status: 'aberta' },
      { id: 'g2', tributo: 'FGTS', vencimento: '2026-12-07', status: 'paga' },
      { id: 'g3', tributo: 'ISS', vencimento: '2026-12-10' },
    ],
    certidoes: [{ id: 'c1', nome: 'Federal', validade: '2027-01-15' }],
    pendencias: [{ id: 'p1', titulo: 'Extrato', prazo: '2026-12-15', status: 'aberta' }, { id: 'p2', titulo: 'Nota', prazo: '2026-12-01', status: 'resolvida' }],
    cbsApuracoes: [{ id: 'a1', situacao: 'apresentada', limiteAjuste: '2026-12-31' }, { id: 'a2', situacao: 'confirmada', limiteAjuste: '2026-11-30' }],
  }, '2026-12-12');
  assert.deepEqual(agenda.map((i) => i.id), ['g3', 'p1', 'g1', 'a1', 'c1']);
  assert.equal(agenda[0].atrasado, true);
  assert.equal(agenda[1].atrasado, false);
});

test('erros internos não vazam detalhes', () => {
  const amb = ambiente();
  amb.dados.ler = () => { throw new Error('segredo do Drive'); };
  const r = Nucleo.criar(amb).executar({ acao: 'solicitarCodigo', email: 'contador@escritorio.exemplo' });
  assert.equal(r.erro.codigo, 'interno');
  assert.doesNotMatch(JSON.stringify(r), /segredo/);
  assert.equal(Nucleo.criar(amb).executar({ acao: 'toString' }).erro.codigo, 'requisicao');
  assert.equal(Nucleo.criar(amb).executar(null).erro.codigo, 'requisicao');
});

test('painel: apps-script/Portal.html está em dia com os arquivos da tela', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { montar } = require('../montar.js');
  const atual = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Portal.html'), 'utf8');
  assert.equal(atual, montar(), 'Rode "node montar.js" dentro da pasta portal.');
  assert.doesNotMatch(atual, /src="(app|demo|config)\.js"/);
});
