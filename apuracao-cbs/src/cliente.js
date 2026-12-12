/**
 * Cliente das APIs da Apuração Assistida da CBS (Receita Federal), versão 2.
 * Documentação: https://docs.receitafederal.gov.br/apuracao-cbs/
 *
 * - Autenticação OAuth2 (client credentials) no portal Receita Integra; o token é guardado e reaproveitado.
 * - Consultas assíncronas (débitos, créditos, pagamentos e recolhimentos/RAD): abre a solicitação, acompanha a
 *   situação e baixa o arquivo pela URL assinada.
 * - Geração de DARF, também assíncrona desde a versão 1.1 da documentação (07/12/2026): recolhimento pelo
 *   adquirente (RAD) e pagamento como contribuinte (PCONT). O resultado vem no arquivo de retorno.
 *
 * Nunca registra o token, o segredo nem a URL assinada.
 */
import { cnpjBase, chaveDfe, ErroDeEntrada, periodo, tiquete, urlRetorno, valorEmReais } from "./validacao.js";

/** A Receita recusou ou não concluiu o pedido. `codigo` é o codigoErro/cdRetorno devolvido, quando há. */
export class ErroDaApi extends Error {
  constructor(mensagem, { status = null, codigo = null, dados = null } = {}) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
    this.dados = dados;
  }
}

/** As consultas assíncronas aceitam no máximo 4 chamadas por API, por dia e por credencial. */
export class ErroDeCota extends Error {}

export const CONSULTAS = {
  debitos: "Débitos de CBS em operações de consumo",
  creditos: "Créditos de CBS em operações de consumo",
  pagamentos: "Pagamentos de CBS (próprios e por adquirentes)",
  recolhimentos: "Recolhimentos de CBS como adquirente (RAD)",
};

export const COTA_DIARIA = 4;
/** O DARF de RAD aceita de 1 a 99 documentos por pedido. */
export const MAX_DOCUMENTOS_RAD = 99;
/** Caminho das APIs em cada ambiente. A Produção Restrita é o ambiente de testes da Receita. */
export const AMBIENTES = { producao: "/apuracao-cbs/v2", "producao-restrita": "/prr-apuracao-cbs/v2" };
const SITUACOES_FINAIS = new Set(["CONCLUIDA", "ERRO", "EXPIRADA"]);

/** Data de hoje em Brasília (AAAA-MM-DD): a cota da Receita reinicia à meia-noite. */
export const hojeEmBrasilia = (agora = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);

/**
 * @param {object} op
 * @param {string} op.clientId
 * @param {string} op.clientSecret
 * @param {string} [op.base] endereço das APIs
 * @param {"producao"|"producao-restrita"} [op.ambiente] produção por padrão
 * @param {{ ler(): object, gravar(dados: object): void }} [op.cota] onde guardar o uso diário (padrão: só na memória)
 */
export function criarCliente({
  clientId,
  clientSecret,
  base = "https://api.receitafederal.gov.br",
  ambiente = "producao",
  buscar = fetch,
  agora = () => new Date(),
  esperar = (ms) => new Promise((ok) => setTimeout(ok, ms)),
  tempoLimiteMs = 30_000,
  cota = memoriaDeCota(),
}) {
  if (!clientId || !clientSecret) throw new ErroDeEntrada("Informe RECEITA_CLIENT_ID e RECEITA_CLIENT_SECRET (credencial gerada no portal Receita Integra).");
  base = base.replace(/\/+$/, "");
  const api = AMBIENTES[ambiente];
  if (!api) throw new ErroDeEntrada(`Ambiente desconhecido: "${ambiente}". Use: ${Object.keys(AMBIENTES).join(", ")}.`);
  let token = null; // { valor, validoAte }

  async function chamar(url, init = {}) {
    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(new Error("Tempo esgotado")), tempoLimiteMs);
    try {
      const resposta = await buscar(url, { ...init, signal: controle.signal, redirect: "error" });
      const texto = await resposta.text();
      let json = null;
      try {
        json = texto ? JSON.parse(texto) : null;
      } catch {
        json = null;
      }
      return { status: resposta.status, ok: resposta.ok, json, texto };
    } catch (erro) {
      throw new ErroDaApi(`Não foi possível falar com a Receita Federal: ${erro.message}`);
    } finally {
      clearTimeout(relogio);
    }
  }

  /** Token OAuth2 (client credentials), reaproveitado até 1 minuto antes de vencer. */
  async function obterToken() {
    if (token && token.validoAte > agora().getTime()) return token.valor;
    const r = await chamar(`${base}/token`, {
      method: "POST",
      headers: {
        authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json",
      },
      body: "grant_type=client_credentials",
    });
    if (!r.ok || typeof r.json?.access_token !== "string") {
      throw new ErroDaApi("A Receita recusou a credencial ao gerar o token. Confira RECEITA_CLIENT_ID e RECEITA_CLIENT_SECRET.", { status: r.status, codigo: r.json?.error || null });
    }
    const segundos = Number(r.json.expires_in) > 0 ? Number(r.json.expires_in) : 3600;
    token = { valor: r.json.access_token, validoAte: agora().getTime() + Math.max(segundos - 60, 30) * 1000 };
    return token.valor;
  }

  async function chamarComToken(caminho, { metodo = "GET", corpo } = {}) {
    const fazer = async () =>
      chamar(`${base}${caminho}`, {
        method: metodo,
        headers: { authorization: `Bearer ${await obterToken()}`, accept: "application/json", ...(corpo !== undefined ? { "content-type": "application/json" } : {}) },
        body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      });
    let r = await fazer();
    if (r.status === 401 && token) {
      token = null; // token vencido antes da hora: pede outro uma vez
      r = await fazer();
    }
    return r;
  }

  const erroDe = (r, padrao) => {
    const codigo = r.json?.codigoErro || r.json?.cdRetorno || null;
    let mensagem = r.json?.mensagemErro || r.json?.mensagem || padrao;
    if (r.status === 429 && !r.json?.mensagemErro) mensagem = `A Receita recusou o pedido: a cota de ${COTA_DIARIA} chamadas por dia desta API já foi usada. Ela reinicia à meia-noite.`;
    return new ErroDaApi(codigo ? `${mensagem} (${codigo})` : mensagem, { status: r.status, codigo, dados: r.json });
  };

  /** Registra o uso da cota; recusa antes de chamar se as 4 do dia já foram usadas. */
  function usarCota(tipo) {
    const dia = hojeEmBrasilia(agora());
    const dados = cota.ler();
    const usadas = dados[dia]?.[tipo] || 0;
    if (usadas >= COTA_DIARIA) {
      throw new ErroDeCota(`A cota de ${COTA_DIARIA} consultas de "${tipo}" por dia já foi usada nesta credencial. Ela reinicia à meia-noite.`);
    }
    // Guarda só o dia de hoje: o arquivo não cresce.
    cota.gravar({ [dia]: { ...(dados[dia] || {}), [tipo]: usadas + 1 } });
  }

  /** Quantas consultas de cada tipo ainda restam hoje. */
  function cotaRestante() {
    const usadas = cota.ler()[hojeEmBrasilia(agora())] || {};
    return Object.fromEntries(Object.keys(CONSULTAS).map((tipo) => [tipo, COTA_DIARIA - (usadas[tipo] || 0)]));
  }

  /** Abre uma consulta assíncrona. Devolve { tiquete, segundosEstimados }. */
  async function solicitar(tipo, cnpj, { webhook = "" } = {}) {
    if (!CONSULTAS[tipo]) throw new ErroDeEntrada(`Consulta desconhecida: "${tipo}". Use: ${Object.keys(CONSULTAS).join(", ")}.`);
    const raiz = cnpjBase(cnpj);
    const corpo = { urlRetorno: urlRetorno(webhook) };
    usarCota(tipo);
    return abrir(`/${tipo}/${raiz}`, corpo, `A Receita não abriu a consulta de ${tipo}.`);
  }

  /** Abre uma solicitação assíncrona (consulta ou DARF): a Receita responde 201 com o tíquete. */
  async function abrir(caminho, corpo, padrao) {
    const r = await chamarComToken(`${api}${caminho}`, { metodo: "POST", corpo });
    if (r.status !== 201 || typeof r.json?.tiqueteSolicitacao !== "string") throw erroDe(r, padrao);
    return { tiquete: r.json.tiqueteSolicitacao, segundosEstimados: Number.isInteger(r.json.tEASegundos) ? r.json.tEASegundos : -1 };
  }

  /** Situação de uma consulta: PENDENTE, EM_PROCESSAMENTO, CONCLUIDA, ERRO ou EXPIRADA. */
  async function situacao(tiqueteSolicitacao) {
    const t = tiquete(tiqueteSolicitacao);
    const r = await chamarComToken(`${api}/situacao/${encodeURIComponent(t)}`);
    if (!r.ok || typeof r.json?.situacao !== "string") throw erroDe(r, "Não foi possível consultar a situação da solicitação.");
    const s = { situacao: r.json.situacao, codigoErro: r.json.codigoErro || null, mensagemErro: r.json.mensagemErro || null };
    if (r.json.dadosInvalidos) s.dadosInvalidos = r.json.dadosInvalidos; // ex.: quais chaves o DARF de RAD recusou
    return s;
  }

  /** Baixa o arquivo de retorno de uma consulta concluída (pela URL assinada, sem token). */
  async function baixar(tiqueteSolicitacao) {
    const t = tiquete(tiqueteSolicitacao);
    const r = await chamarComToken(`${api}/download/${encodeURIComponent(t)}`);
    if (!r.ok || typeof r.json?.urlAssinada !== "string") throw erroDe(r, "O arquivo de retorno não está disponível.");
    if (r.json.urlAssinadaExpiraEm && Date.parse(r.json.urlAssinadaExpiraEm) <= agora().getTime()) {
      throw new ErroDaApi("O link de download já expirou. Abra uma nova consulta.", { codigo: "URL_EXPIRADA" });
    }
    const arquivo = await chamar(r.json.urlAssinada); // sem Bearer nem cabeçalhos extras, como manda a documentação
    if (!arquivo.ok || arquivo.json === null) throw new ErroDaApi("Não foi possível baixar o arquivo de retorno.", { status: arquivo.status });
    return arquivo.json;
  }

  /** Acompanha uma solicitação aberta até concluir (até `maxMinutos`) e baixa o arquivo de retorno. */
  async function acompanhar({ tiquete: t, segundosEstimados }, { maxMinutos = 30, intervaloSegundos = 30, aoMudar = () => {} } = {}) {
    aoMudar({ situacao: "ABERTA", tiquete: t, segundosEstimados });
    const limite = agora().getTime() + maxMinutos * 60_000;
    let ultima = null;
    await esperar(Math.min(Math.max(segundosEstimados, 5), intervaloSegundos) * 1000);
    for (;;) {
      const s = await situacao(t);
      if (s.situacao !== ultima) aoMudar({ ...s, tiquete: t });
      ultima = s.situacao;
      if (s.situacao === "CONCLUIDA") return { tiquete: t, arquivo: await baixar(t) };
      if (SITUACOES_FINAIS.has(s.situacao)) {
        throw new ErroDaApi(`A solicitação terminou em ${s.situacao}: ${s.mensagemErro || "sem detalhes"}${s.codigoErro ? ` (${s.codigoErro})` : ""}`, { codigo: s.codigoErro, dados: { tiquete: t, dadosInvalidos: s.dadosInvalidos || null } });
      }
      if (agora().getTime() >= limite) {
        throw new ErroDaApi(`A solicitação ainda não terminou. Acompanhe depois com o tíquete ${t} (a Receita processa em até 4 horas).`, { codigo: "AINDA_EM_PROCESSAMENTO", dados: { tiquete: t } });
      }
      await esperar(intervaloSegundos * 1000);
    }
  }

  /**
   * Consulta completa: abre, acompanha a situação até concluir e baixa o arquivo.
   * `aoMudar` recebe cada situação nova, para mostrar o andamento.
   */
  async function consultar(tipo, cnpj, opcoes = {}) {
    return acompanhar(await solicitar(tipo, cnpj), opcoes);
  }

  /** Lê o arquivo de retorno de um DARF: { tiquete, darf, pagamento } ou erro com o cdRetorno da Receita. */
  function resultadoDoDarf(tiqueteSolicitacao, arquivo) {
    if (arquivo?.cdRetorno !== "DARF_GERADO" || !arquivo.darf || !arquivo.informacoesPagamento) {
      const codigo = arquivo?.cdRetorno || null;
      const mensagem = arquivo?.mensagem || "A Receita não gerou o DARF.";
      throw new ErroDaApi(codigo ? `${mensagem} (${codigo})` : mensagem, { codigo, dados: { tiquete: tiqueteSolicitacao, dadosInvalidos: arquivo?.dadosInvalidos || null } });
    }
    return { tiquete: tiqueteSolicitacao, darf: arquivo.darf, pagamento: arquivo.informacoesPagamento };
  }

  /**
   * DARF de recolhimento pelo adquirente (RAD): um único DARF para 1 a 99 documentos fiscais.
   * itens: [{ chave, valorParcial? }]. Sem valorParcial em nenhum item, paga o total; no pagamento parcial,
   * todos os itens precisam de valor (a Receita exige um valor por chave, na mesma ordem).
   * A soma dos valores principais deve ser de ao menos R$ 10,00; quem confere é a Receita.
   */
  async function gerarDarfRad(cnpj, itens, { webhook = "", ...opcoes } = {}) {
    const raiz = cnpjBase(cnpj);
    if (!Array.isArray(itens) || itens.length === 0) throw new ErroDeEntrada("Informe ao menos uma chave de documento fiscal.");
    if (itens.length > MAX_DOCUMENTOS_RAD) throw new ErroDeEntrada(`A Receita aceita no máximo ${MAX_DOCUMENTOS_RAD} documentos por DARF de RAD. Divida em mais de um pedido.`);
    const chaves = itens.map((item) => chaveDfe(item?.chave));
    if (new Set(chaves).size !== chaves.length) throw new ErroDeEntrada("Há chave de documento fiscal repetida no pedido.");
    const temValor = (item) => item.valorParcial !== undefined && item.valorParcial !== null && item.valorParcial !== "";
    const comValor = itens.filter(temValor).length;
    if (comValor !== 0 && comValor !== itens.length) {
      throw new ErroDeEntrada("No pagamento parcial, informe o valor de todos os documentos. Para pagar o total, não informe valor em nenhum.");
    }
    const corpo = { urlRetorno: urlRetorno(webhook), chaveDFE: chaves, opcaoPagamento: comValor ? "PAGAMENTO_PARCIAL" : "PAGAMENTO_TOTAL" };
    if (comValor) corpo.valorDarfParcial = itens.map((item) => valorEmReais(item.valorParcial));
    const { tiquete: t, arquivo } = await acompanhar(await abrir(`/rad/${raiz}`, corpo, "A Receita não aceitou o pedido de DARF de RAD."), opcoes);
    return { chaves, ...resultadoDoDarf(t, arquivo) };
  }

  /** DARF de pagamento de CBS como contribuinte (PCONT) de um período. Sem valorParcial, paga o total. */
  async function gerarDarfPcont(cnpj, { pa, valorParcial, webhook = "", ...opcoes } = {}) {
    const raiz = cnpjBase(cnpj);
    const parcial = valorParcial !== undefined && valorParcial !== null && valorParcial !== "";
    const corpo = { urlRetorno: urlRetorno(webhook), pa: periodo(pa), opcaoPagamento: parcial ? "PAGAMENTO_PARCIAL" : "PAGAMENTO_TOTAL" };
    if (parcial) corpo.valorDarfParcial = valorEmReais(valorParcial);
    const { tiquete: t, arquivo } = await acompanhar(await abrir(`/pcont/${raiz}`, corpo, "A Receita não aceitou o pedido de DARF de PCONT."), opcoes);
    return resultadoDoDarf(t, arquivo);
  }

  /** Lê o arquivo de retorno de um DARF já baixado (para retomar pelo tíquete depois de uma espera longa). */
  const lerDarf = (arquivo, tiqueteSolicitacao = arquivo?.tiqueteSolicitacao ?? null) => resultadoDoDarf(tiqueteSolicitacao, arquivo);

  return { solicitar, situacao, baixar, consultar, gerarDarfRad, gerarDarfPcont, lerDarf, cotaRestante };
}

/** Uso da cota guardado só na memória (para testes ou uso pontual). */
export function memoriaDeCota() {
  let dados = {};
  return { ler: () => dados, gravar: (novos) => { dados = novos; } };
}
