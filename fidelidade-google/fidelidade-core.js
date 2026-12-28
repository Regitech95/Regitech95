/* Fidelidade digital + avaliação Google — regras puras e testáveis.
 *
 * Sem servidor nesta demonstração: o estado vive no navegador (script.js
 * persiste em localStorage). Num projeto real, cadastro, pontos, resgates,
 * indicações e avaliações rodam no servidor, com verificação do WhatsApp
 * por código, para ninguém mexer no saldo de outra pessoa.
 *
 * Regra de ouro da avaliação: o link público do Google é oferecido a TODOS
 * os clientes, qualquer que seja a nota interna (1 a 5). Filtrar só quem
 * deu nota alta ("review gating") viola a política do Google e engana quem
 * lê as avaliações — aqui isso é impossível por desenho: registrarAvaliacao
 * sempre devolve oferecerGoogle = true.
 *
 * Pagamento não passa por aqui: esta página nunca pede nem guarda número,
 * validade ou CVV de cartão. Texto parecido com cartão é recusado.
 */
(function (raiz, fabrica) {
  "use strict";
  var api = fabrica();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.FidelidadeCore = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var CONFIG_PADRAO = {
    nomeNegocio: "Clube Aurora",
    /* 1 ponto por R$ 1 gasto. O dono pode mudar (ex.: 2 = dobro de pontos,
       0,5 = 1 ponto a cada R$ 2). */
    pontosPorReal: 1,
    /* Arredondamento dos pontos de uma compra:
       "baixo"   -> fração é descartada (R$ 49,90 = 49 pontos a 1 ponto/R$1)
       "proximo" -> arredonda para o inteiro mais perto (R$ 49,90 = 50)
       "cima"    -> qualquer fração vira ponto (R$ 49,10 = 50) */
    arredondamento: "baixo",
    premio: { nome: "R$ 20 de desconto na próxima compra ou atendimento", custoPontos: 200 },
    bonusIndicado: 50,   /* pontos de quem foi indicado (na 1ª compra) */
    bonusIndicador: 50,  /* pontos de quem indicou (na 1ª compra do indicado) */
    /* Níveis pelo total de pontos já ganhos na vida (não cai ao resgatar). */
    niveis: [
      { nome: "Bronze", minimo: 0 },
      { nome: "Prata", minimo: 200 },
      { nome: "Ouro", minimo: 500 },
      { nome: "Diamante", minimo: 1000 }
    ],
    /* Link fictício de demonstração. No cliente real, trocar pelo link de
       avaliação do Perfil da Empresa no Google dele. */
    googleAvaliacaoUrl: "https://www.google.com/maps/search/?api=1&query=negocio-exemplo",
    whatsappNegocio: "5511900000000" /* fictício, só para a mensagem pronta */
  };

  var DDDS_VALIDOS = {};
  ("11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 " +
   "51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 " +
   "91 92 93 94 95 96 97 98 99").split(" ").forEach(function (d) { DDDS_VALIDOS[d] = true; });

  /* ---------- utilidades ---------- */

  function escaparHtml(texto) {
    return String(texto == null ? "" : texto).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* Sequência de 14 a 19 dígitos (com espaços ou hífens) parece cartão.
     WhatsApp brasileiro tem no máximo 13 dígitos com o 55, então não colide. */
  function pareceCartao(texto) {
    var sequencias = String(texto == null ? "" : texto).match(/\d[\d\s-]{11,}\d/g) || [];
    return sequencias.some(function (s) {
      var digitos = s.replace(/\D/g, "").length;
      return digitos >= 14 && digitos <= 19;
    });
  }

  function recusarCartao(texto) {
    return pareceCartao(texto)
      ? "Não informe número de cartão aqui. Esta página nunca pede nem guarda dados de cartão — pagamento é pelo Pix do negócio ou pelo link seguro da operadora."
      : null;
  }

  function normalizarTexto(texto) {
    return String(texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  /* ---------- validação de entrada ---------- */

  function validarWhatsApp(entrada) {
    var bruto = String(entrada == null ? "" : entrada).trim();
    if (!bruto) return { ok: false, erro: "Informe o WhatsApp com DDD." };
    if (pareceCartao(bruto)) return { ok: false, erro: recusarCartao(bruto) };
    var digitos = bruto.replace(/\D/g, "");
    if (digitos.length >= 12 && digitos.slice(0, 2) === "55") digitos = digitos.slice(2);
    if (digitos.length !== 11) {
      return { ok: false, erro: "WhatsApp deve ter DDD + 9 dígitos. Ex.: (11) 98765-4321." };
    }
    var ddd = digitos.slice(0, 2);
    if (!DDDS_VALIDOS[ddd]) return { ok: false, erro: "DDD " + ddd + " não é um DDD válido do Brasil." };
    if (digitos[2] !== "9") {
      return { ok: false, erro: "Celular brasileiro começa com 9 depois do DDD. Confira o número." };
    }
    if (/^(\d)\1+$/.test(digitos.slice(2))) {
      return { ok: false, erro: "Esse número parece inventado (dígitos repetidos). Confira o WhatsApp." };
    }
    return {
      ok: true,
      numero: "55" + digitos,
      formatado: "(" + ddd + ") " + digitos.slice(2, 7) + "-" + digitos.slice(7)
    };
  }

  function validarNome(nome) {
    var limpo = String(nome == null ? "" : nome).trim().replace(/\s+/g, " ");
    if (limpo.length < 2) return { ok: false, erro: "Informe seu nome." };
    if (limpo.length > 80) return { ok: false, erro: "Nome muito longo (máximo 80 caracteres)." };
    var erroCartao = recusarCartao(limpo);
    if (erroCartao) return { ok: false, erro: erroCartao };
    if (!/[A-Za-zÀ-ÿ]/.test(limpo)) return { ok: false, erro: "Informe um nome válido." };
    return { ok: true, nome: limpo };
  }

  /* Aceita 49.9, "49,90", "R$ 49,90", "1.234,56". */
  function parseValorBR(entrada) {
    if (typeof entrada === "number") return isFinite(entrada) ? entrada : NaN;
    var texto = String(entrada == null ? "" : entrada).trim().replace(/R\$\s*/i, "");
    if (!texto) return NaN;
    if (texto.indexOf(",") !== -1) texto = texto.replace(/\./g, "").replace(",", ".");
    var valor = Number(texto);
    return isFinite(valor) ? valor : NaN;
  }

  function formatarReais(valor) {
    var v = Number(valor) || 0;
    return "R$ " + v.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  /* ---------- pontos e níveis ---------- */

  function calcularPontos(valorReais, config) {
    var cfg = config || CONFIG_PADRAO;
    var valor = parseValorBR(valorReais);
    var taxa = Number(cfg.pontosPorReal);
    if (!isFinite(valor) || valor <= 0 || !isFinite(taxa) || taxa <= 0) return 0;
    var bruto = valor * taxa;
    if (cfg.arredondamento === "cima") return Math.ceil(bruto - 1e-9);
    if (cfg.arredondamento === "proximo") return Math.round(bruto);
    return Math.floor(bruto + 1e-9); /* "baixo": fração descartada */
  }

  function explicarArredondamento(config) {
    var cfg = config || CONFIG_PADRAO;
    var taxa = String(cfg.pontosPorReal).replace(".", ",");
    var regra = cfg.arredondamento === "cima"
      ? "qualquer fração de ponto arredonda para cima"
      : cfg.arredondamento === "proximo"
        ? "a fração de ponto arredonda para o inteiro mais perto"
        : "a fração de ponto é descartada (só contam reais inteiros na conta)";
    return taxa + (Number(cfg.pontosPorReal) === 1 ? " ponto" : " pontos") +
      " por real gasto; " + regra + ". Ex.: " + formatarReais(49.90) + " = " +
      calcularPontos(49.90, cfg) + " pontos.";
  }

  function nivelAtual(totalAcumulado, config) {
    var cfg = config || CONFIG_PADRAO;
    var niveis = (cfg.niveis || CONFIG_PADRAO.niveis).slice().sort(function (a, b) {
      return a.minimo - b.minimo;
    });
    var total = Math.max(0, Number(totalAcumulado) || 0);
    var atual = niveis[0];
    var proximo = null;
    for (var i = 0; i < niveis.length; i++) {
      if (total >= niveis[i].minimo) atual = niveis[i];
      else { proximo = niveis[i]; break; }
    }
    var faltam = proximo ? proximo.minimo - total : 0;
    var progresso = 100;
    if (proximo) {
      var faixa = proximo.minimo - atual.minimo;
      progresso = faixa > 0 ? Math.min(100, Math.round(((total - atual.minimo) / faixa) * 100)) : 100;
    }
    return { atual: atual, proximo: proximo, faltam: faltam, progresso: progresso };
  }

  function validarLinkGoogle(url) {
    var texto = String(url || "").trim();
    var m = texto.match(/^https:\/\/([^/?#]+)([/?#].*)?$/i);
    if (!m) return { ok: false, erro: "O link de avaliação precisa começar com https://." };
    var host = m[1].toLowerCase();
    var permitidos = ["www.google.com", "google.com", "maps.google.com", "g.page", "maps.app.goo.gl"];
    if (permitidos.indexOf(host) === -1) {
      return { ok: false, erro: "Use o link oficial de avaliação do Google do negócio (google.com, g.page ou maps.app.goo.gl)." };
    }
    return { ok: true, url: texto };
  }

  /* ---------- estado ---------- */

  function criarEstado(config) {
    return {
      config: Object.assign({}, CONFIG_PADRAO, config || {}),
      clientes: [],
      historico: [],   /* {id, clienteId, tipo, pontos, descricao, quando} */
      resgates: [],    /* {codigo, clienteId, premio, custoPontos, status, quando, usadoEm} */
      avaliacoes: [],  /* {id, clienteId, nota, comentario, quando, googleOferecido} */
      seq: 1
    };
  }

  function proximoId(estado, prefixo) {
    return prefixo + "-" + (estado.seq++);
  }

  var ALFABETO_CODIGO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  function sufixoAleatorio(tamanho, aleatorio) {
    var rand = aleatorio || Math.random;
    var saida = "";
    for (var i = 0; i < tamanho; i++) {
      saida += ALFABETO_CODIGO[Math.floor(rand() * ALFABETO_CODIGO.length) % ALFABETO_CODIGO.length];
    }
    return saida;
  }

  function gerarCodigoIndicacao(estado, nome, aleatorio) {
    var base = normalizarTexto(nome).replace(/[^a-z]/g, "").slice(0, 4).toUpperCase() || "CLUB";
    for (var tentativa = 0; tentativa < 50; tentativa++) {
      var codigo = base + "-" + sufixoAleatorio(4, aleatorio);
      var existe = estado.clientes.some(function (c) { return c.codigoIndicacao === codigo; });
      if (!existe) return codigo;
    }
    return base + "-" + sufixoAleatorio(6, aleatorio);
  }

  function buscarCliente(estado, clienteId) {
    return estado.clientes.filter(function (c) { return c.id === clienteId; })[0] || null;
  }
  function buscarPorWhatsApp(estado, numeroNormalizado) {
    return estado.clientes.filter(function (c) { return c.whatsapp === numeroNormalizado; })[0] || null;
  }
  function buscarPorCodigo(estado, codigo) {
    var limpo = String(codigo || "").trim().toUpperCase();
    if (!limpo) return null;
    return estado.clientes.filter(function (c) { return c.codigoIndicacao === limpo; })[0] || null;
  }

  function lancarHistorico(estado, cliente, tipo, pontos, descricao, quando) {
    var item = {
      id: proximoId(estado, "mov"), clienteId: cliente.id, tipo: tipo,
      pontos: pontos, descricao: descricao, quando: quando
    };
    estado.historico.unshift(item);
    return item;
  }

  function creditar(estado, cliente, pontos, tipo, descricao, quando) {
    cliente.pontos += pontos;
    if (pontos > 0) cliente.totalAcumulado += pontos;
    return lancarHistorico(estado, cliente, tipo, pontos, descricao, quando);
  }

  /* ---------- cadastro e indicação ---------- */

  function cadastrarCliente(estado, dados, opcoes) {
    var opts = opcoes || {};
    var quando = opts.agora || new Date().toISOString();
    dados = dados || {};

    var nome = validarNome(dados.nome);
    if (!nome.ok) return { ok: false, erro: nome.erro };
    var whats = validarWhatsApp(dados.whatsapp);
    if (!whats.ok) return { ok: false, erro: whats.erro };
    if (!dados.consentimento) {
      return { ok: false, erro: "Para participar, autorize o uso do nome e do WhatsApp para o clube de fidelidade (LGPD). Você pode sair quando quiser." };
    }
    /* Anti-fraude básico: um cadastro por WhatsApp. */
    if (buscarPorWhatsApp(estado, whats.numero)) {
      return { ok: false, erro: "Este WhatsApp já está cadastrado no clube. Use “Já sou cliente” para ver seu saldo." };
    }

    var indicador = null;
    var codigo = String(dados.codigoIndicacao || "").trim().toUpperCase();
    if (codigo) {
      indicador = buscarPorCodigo(estado, codigo);
      if (!indicador) return { ok: false, erro: "Código de indicação não encontrado. Confira o código ou cadastre sem ele." };
      /* Anti-fraude básico: ninguém indica a si mesmo. */
      if (indicador.whatsapp === whats.numero) {
        return { ok: false, erro: "Você não pode usar o seu próprio código de indicação." };
      }
    }

    var cliente = {
      id: proximoId(estado, "cli"),
      nome: nome.nome,
      whatsapp: whats.numero,
      whatsappFormatado: whats.formatado,
      codigoIndicacao: gerarCodigoIndicacao(estado, nome.nome, opts.aleatorio),
      pontos: 0,
      totalAcumulado: 0,
      indicadoPorId: indicador ? indicador.id : null,
      /* Bônus dos dois lados só libera na primeira compra/atendimento
         registrado pelo dono — cadastro sozinho não gera ponto. */
      bonusIndicacaoPendente: !!indicador,
      primeiraCompraRegistrada: false,
      consentimentoEm: quando,
      criadoEm: quando
    };
    estado.clientes.push(cliente);
    lancarHistorico(estado, cliente, "cadastro", 0,
      indicador
        ? "Cadastro com indicação de " + indicador.nome + ". Bônus libera na primeira compra/atendimento registrado."
        : "Cadastro no clube de fidelidade.", quando);
    return { ok: true, cliente: cliente, indicador: indicador };
  }

  function cancelarIndicacaoPendente(estado, clienteId, quando) {
    var cliente = buscarCliente(estado, clienteId);
    if (!cliente) return { ok: false, erro: "Cliente não encontrado." };
    if (!cliente.bonusIndicacaoPendente) {
      return { ok: false, erro: "Não há indicação pendente para este cliente (já liberada ou inexistente)." };
    }
    cliente.bonusIndicacaoPendente = false;
    cliente.indicadoPorId = null;
    lancarHistorico(estado, cliente, "indicacao-cancelada", 0,
      "Indicação pendente cancelada pelo dono antes da primeira compra.",
      quando || new Date().toISOString());
    return { ok: true, cliente: cliente };
  }

  /* ---------- compra / atendimento ---------- */

  function registrarCompra(estado, clienteId, valorEntrada, descricao, opcoes) {
    var opts = opcoes || {};
    var quando = opts.agora || new Date().toISOString();
    var cliente = buscarCliente(estado, clienteId);
    if (!cliente) return { ok: false, erro: "Cliente não encontrado." };
    var erroCartao = recusarCartao(descricao);
    if (erroCartao) return { ok: false, erro: erroCartao };
    var valor = parseValorBR(valorEntrada);
    if (!isFinite(valor) || valor <= 0) {
      return { ok: false, erro: "Informe o valor da compra/atendimento em reais (ex.: 49,90)." };
    }
    if (valor > 100000) return { ok: false, erro: "Valor muito alto para um atendimento. Confira o valor." };

    var cfg = estado.config;
    var pontosCompra = calcularPontos(valor, cfg);
    var texto = String(descricao || "").trim().slice(0, 120) || "Compra/atendimento";
    creditar(estado, cliente, pontosCompra, "compra",
      texto + " — " + formatarReais(valor) + " = " + pontosCompra + " pontos", quando);

    var bonusIndicado = 0;
    var bonusIndicador = 0;
    var indicador = null;
    var primeira = !cliente.primeiraCompraRegistrada;
    cliente.primeiraCompraRegistrada = true;

    if (primeira && cliente.bonusIndicacaoPendente && cliente.indicadoPorId) {
      indicador = buscarCliente(estado, cliente.indicadoPorId);
      cliente.bonusIndicacaoPendente = false;
      bonusIndicado = Math.max(0, Math.floor(Number(cfg.bonusIndicado) || 0));
      if (bonusIndicado > 0) {
        creditar(estado, cliente, bonusIndicado, "bonus-indicado",
          "Bônus de boas-vindas por indicação (primeira compra registrada)", quando);
      }
      if (indicador) {
        bonusIndicador = Math.max(0, Math.floor(Number(cfg.bonusIndicador) || 0));
        if (bonusIndicador > 0) {
          creditar(estado, indicador, bonusIndicador, "bonus-indicador",
            "Bônus por indicar " + cliente.nome + " (primeira compra dela registrada)", quando);
        }
      }
    }

    return {
      ok: true, cliente: cliente, valor: valor, pontosCompra: pontosCompra,
      primeiraCompra: primeira, bonusIndicado: bonusIndicado,
      bonusIndicador: bonusIndicador, indicador: indicador
    };
  }

  /* ---------- resgate ---------- */

  function resgatarPremio(estado, clienteId, opcoes) {
    var opts = opcoes || {};
    var quando = opts.agora || new Date().toISOString();
    var cliente = buscarCliente(estado, clienteId);
    if (!cliente) return { ok: false, erro: "Cliente não encontrado." };
    var premio = estado.config.premio || CONFIG_PADRAO.premio;
    var custo = Math.floor(Number(premio.custoPontos) || 0);
    if (custo <= 0) return { ok: false, erro: "Prêmio não configurado pelo dono." };
    if (cliente.pontos < custo) {
      return {
        ok: false,
        erro: "Saldo insuficiente: você tem " + cliente.pontos + " pontos e o prêmio custa " +
          custo + ". Faltam " + (custo - cliente.pontos) + " pontos.",
        faltam: custo - cliente.pontos
      };
    }
    var codigo;
    do { codigo = "RES-" + sufixoAleatorio(6, opts.aleatorio); }
    while (estado.resgates.some(function (r) { return r.codigo === codigo; }));

    cliente.pontos -= custo;
    lancarHistorico(estado, cliente, "resgate", -custo,
      "Resgate: " + premio.nome + " (código " + codigo + ")", quando);
    var resgate = {
      codigo: codigo, clienteId: cliente.id, premio: premio.nome,
      custoPontos: custo, status: "pendente", quando: quando, usadoEm: null
    };
    estado.resgates.unshift(resgate);
    return { ok: true, cliente: cliente, resgate: resgate };
  }

  function validarResgate(estado, codigoEntrada, quando) {
    var codigo = String(codigoEntrada || "").trim().toUpperCase();
    if (!codigo) return { ok: false, erro: "Informe o código do resgate." };
    var resgate = estado.resgates.filter(function (r) { return r.codigo === codigo; })[0];
    if (!resgate) return { ok: false, erro: "Código de resgate não encontrado. Confira as letras e números." };
    if (resgate.status === "utilizado") {
      return { ok: false, erro: "Este código já foi utilizado. Cada código vale uma única vez.", resgate: resgate };
    }
    resgate.status = "utilizado";
    resgate.usadoEm = quando || new Date().toISOString();
    var cliente = buscarCliente(estado, resgate.clienteId);
    if (cliente) {
      lancarHistorico(estado, cliente, "resgate-utilizado", 0,
        "Prêmio entregue e código " + codigo + " baixado pelo dono.", resgate.usadoEm);
    }
    return { ok: true, resgate: resgate, cliente: cliente };
  }

  /* ---------- avaliação Google (sempre para todos) ---------- */

  function deveOferecerAvaliacaoGoogle(nota) {
    var n = Number(nota);
    return Number.isInteger(n) && n >= 1 && n <= 5; /* qualquer nota: sim */
  }

  function registrarAvaliacao(estado, dados, opcoes) {
    var opts = opcoes || {};
    var quando = opts.agora || new Date().toISOString();
    dados = dados || {};
    var nota = Number(dados.nota);
    if (!deveOferecerAvaliacaoGoogle(nota)) {
      return { ok: false, erro: "Escolha uma nota de 1 a 5." };
    }
    var erroCartao = recusarCartao(dados.comentario);
    if (erroCartao) return { ok: false, erro: erroCartao };
    var avaliacao = {
      id: proximoId(estado, "ava"),
      clienteId: dados.clienteId || null,
      nota: nota,
      comentario: String(dados.comentario || "").trim().slice(0, 500),
      quando: quando,
      googleOferecido: true /* sempre, nota alta ou baixa */
    };
    estado.avaliacoes.unshift(avaliacao);
    return {
      ok: true, avaliacao: avaliacao,
      oferecerGoogle: true,
      googleUrl: estado.config.googleAvaliacaoUrl
    };
  }

  /* ---------- mensagens prontas ---------- */

  function mensagemPosAtendimento(dados) {
    dados = dados || {};
    var negocio = dados.nomeNegocio || CONFIG_PADRAO.nomeNegocio;
    var primeiroNome = String(dados.nomeCliente || "").trim().split(/\s+/)[0] || "";
    var linhas = [
      "Olá" + (primeiroNome ? ", " + primeiroNome : "") + "! Obrigado pela visita ao " + negocio + "."
    ];
    if (Number(dados.pontosGanhos) > 0) {
      linhas.push("Você ganhou " + dados.pontosGanhos + " pontos no nosso clube de fidelidade" +
        (dados.saldo != null ? " e seu saldo agora é de " + dados.saldo + " pontos" : "") + ".");
    }
    linhas.push("Se quiser, conte como foi sua experiência no Google — avaliação sincera, " +
      "seja ela qual for, ajuda a gente a melhorar e ajuda outras pessoas a escolher:");
    linhas.push(dados.googleUrl || CONFIG_PADRAO.googleAvaliacaoUrl);
    linhas.push("Qualquer coisa, é só responder por aqui.");
    return linhas.join("\n");
  }

  function mensagemIndicacao(dados) {
    dados = dados || {};
    var negocio = dados.nomeNegocio || CONFIG_PADRAO.nomeNegocio;
    return "Oi! Eu participo do clube de fidelidade do " + negocio +
      " e lembrei de você. Cadastrando com meu código " + (dados.codigoIndicacao || "") +
      ", na sua primeira compra/atendimento você ganha " + (dados.bonusIndicado || 0) +
      " pontos de bônus (e eu ganho também). Vale a pena conhecer!";
  }

  function montarLinkWhatsApp(numero, mensagem) {
    var digitos = String(numero || "").replace(/\D/g, "");
    return "https://wa.me/" + digitos + "?text=" + encodeURIComponent(String(mensagem || ""));
  }

  /* ---------- painel / exportação ---------- */

  function resumoPainel(estado) {
    var pontosCirculacao = estado.clientes.reduce(function (s, c) { return s + c.pontos; }, 0);
    var notas = estado.avaliacoes.map(function (a) { return a.nota; });
    return {
      totalClientes: estado.clientes.length,
      pontosCirculacao: pontosCirculacao,
      resgatesPendentes: estado.resgates.filter(function (r) { return r.status === "pendente"; }).length,
      indicacoesPendentes: estado.clientes.filter(function (c) { return c.bonusIndicacaoPendente; }).length,
      avaliacoesSolicitadas: estado.avaliacoes.length,
      notaMediaInterna: notas.length
        ? Math.round((notas.reduce(function (s, n) { return s + n; }, 0) / notas.length) * 10) / 10
        : null
    };
  }

  function celulaCsv(valor) {
    var texto = String(valor == null ? "" : valor);
    if (/^[=+\-@\t\r]/.test(texto)) texto = "'" + texto; /* anti fórmula no Excel */
    return '"' + texto.replace(/"/g, '""') + '"';
  }

  function exportarCsvClientes(estado) {
    var cabecalho = ["Nome", "WhatsApp", "Código de indicação", "Saldo de pontos",
      "Total acumulado", "Nível", "Indicado por", "Primeira compra registrada", "Cadastro"];
    var linhas = [cabecalho.map(celulaCsv).join(";")];
    estado.clientes.forEach(function (c) {
      var indicador = c.indicadoPorId ? buscarCliente(estado, c.indicadoPorId) : null;
      linhas.push([
        c.nome, c.whatsappFormatado, c.codigoIndicacao, c.pontos, c.totalAcumulado,
        nivelAtual(c.totalAcumulado, estado.config).atual.nome,
        indicador ? indicador.nome : "",
        c.primeiraCompraRegistrada ? "sim" : "não",
        c.criadoEm
      ].map(celulaCsv).join(";"));
    });
    return linhas.join("\r\n");
  }

  function historicoDoCliente(estado, clienteId) {
    return estado.historico.filter(function (h) { return h.clienteId === clienteId; });
  }

  return {
    CONFIG_PADRAO: CONFIG_PADRAO,
    escaparHtml: escaparHtml,
    pareceCartao: pareceCartao,
    recusarCartao: recusarCartao,
    validarWhatsApp: validarWhatsApp,
    validarNome: validarNome,
    parseValorBR: parseValorBR,
    formatarReais: formatarReais,
    calcularPontos: calcularPontos,
    explicarArredondamento: explicarArredondamento,
    nivelAtual: nivelAtual,
    validarLinkGoogle: validarLinkGoogle,
    criarEstado: criarEstado,
    buscarCliente: buscarCliente,
    buscarPorWhatsApp: buscarPorWhatsApp,
    buscarPorCodigo: buscarPorCodigo,
    cadastrarCliente: cadastrarCliente,
    cancelarIndicacaoPendente: cancelarIndicacaoPendente,
    registrarCompra: registrarCompra,
    resgatarPremio: resgatarPremio,
    validarResgate: validarResgate,
    deveOferecerAvaliacaoGoogle: deveOferecerAvaliacaoGoogle,
    registrarAvaliacao: registrarAvaliacao,
    mensagemPosAtendimento: mensagemPosAtendimento,
    mensagemIndicacao: mensagemIndicacao,
    montarLinkWhatsApp: montarLinkWhatsApp,
    resumoPainel: resumoPainel,
    exportarCsvClientes: exportarCsvClientes,
    historicoDoCliente: historicoDoCliente
  };
});
