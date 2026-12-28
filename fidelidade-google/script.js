/* Clube Aurora — interface da demonstração.
 * Estado só neste navegador (localStorage). Num projeto real, tudo roda no
 * servidor: cadastro com código de verificação no WhatsApp, pontos, resgates
 * e painel do dono com login no servidor. */
(function () {
  "use strict";
  var C = window.FidelidadeCore;
  var CHAVE = "fidelidade-google-demo-v1";
  var esc = C.escaparHtml;

  function $(id) { return document.getElementById(id); }
  function mostrar(el, texto) { el.textContent = texto || ""; el.hidden = !texto; }
  function dataBR(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  }

  /* ---------- estado + dados fictícios de exemplo ---------- */

  function semear() {
    var e = C.criarEstado();
    var maria = C.cadastrarCliente(e, { nome: "Maria Exemplo", whatsapp: "(11) 98765-0001", consentimento: true }).cliente;
    C.registrarCompra(e, maria.id, "120,00", "Atendimento completo");
    C.registrarCompra(e, maria.id, "85,50", "Retorno");
    var joao = C.cadastrarCliente(e, {
      nome: "João Exemplo", whatsapp: "(11) 97654-0002", consentimento: true,
      codigoIndicacao: maria.codigoIndicacao
    }).cliente;
    C.registrarCompra(e, joao.id, "60,00", "Primeira visita"); /* libera bônus dos dois */
    C.cadastrarCliente(e, {
      nome: "Ana Exemplo", whatsapp: "(11) 96543-0003", consentimento: true,
      codigoIndicacao: maria.codigoIndicacao
    }); /* indicação pendente, aguardando a primeira compra */
    C.registrarAvaliacao(e, { clienteId: maria.id, nota: 5, comentario: "Atendimento ótimo (exemplo)." });
    C.registrarAvaliacao(e, { clienteId: joao.id, nota: 3, comentario: "Demorou um pouco (exemplo)." });
    return { estado: e, clienteAtualId: null };
  }

  function carregar() {
    try {
      var bruto = localStorage.getItem(CHAVE);
      if (bruto) {
        var dados = JSON.parse(bruto);
        if (dados && dados.estado && dados.estado.clientes) return dados;
      }
    } catch (err) { /* segue para a semente */ }
    var inicial = semear();
    salvar(inicial);
    return inicial;
  }

  var dados = carregar();
  var estado = dados.estado;

  function salvar(d) {
    try { localStorage.setItem(CHAVE, JSON.stringify(d || dados)); } catch (err) { /* sem persistir */ }
  }
  function persistirERenderizar() { salvar(); renderizarTudo(); }
  function clienteAtual() {
    return dados.clienteAtualId ? C.buscarCliente(estado, dados.clienteAtualId) : null;
  }

  /* ---------- textos vindos da configuração ---------- */

  function renderizarConfig() {
    var cfg = estado.config;
    var valores = {
      regraPontosCurta: String(cfg.pontosPorReal).replace(".", ",") +
        (Number(cfg.pontosPorReal) === 1 ? " ponto por R$ 1" : " pontos por R$ 1"),
      premioCusto: cfg.premio.custoPontos + " pontos",
      premioNome: cfg.premio.nome,
      premioNomeCurto: "valem: " + cfg.premio.nome,
      bonusIndicado: cfg.bonusIndicado,
      bonusIndicador: cfg.bonusIndicador
    };
    document.querySelectorAll("[data-cfg]").forEach(function (el) {
      var chave = el.getAttribute("data-cfg");
      if (valores[chave] != null) el.textContent = valores[chave];
    });
    $("regra-pontos").textContent = C.explicarArredondamento(cfg);
    /* formulário de configuração do dono */
    $("cfg-pontos-real").value = cfg.pontosPorReal;
    $("cfg-arredondamento").value = cfg.arredondamento;
    $("cfg-premio-nome").value = cfg.premio.nome;
    $("cfg-premio-custo").value = cfg.premio.custoPontos;
    $("cfg-bonus-indicado").value = cfg.bonusIndicado;
    $("cfg-bonus-indicador").value = cfg.bonusIndicador;
    $("cfg-google-url").value = cfg.googleAvaliacaoUrl;
  }

  /* ---------- minha conta ---------- */

  function itemHistorico(h) {
    var classe = h.pontos > 0 ? "pontos-positivo" : h.pontos < 0 ? "pontos-negativo" : "pontos-neutro";
    var sinal = h.pontos > 0 ? "+" + h.pontos : String(h.pontos);
    return "<li><span>" + esc(h.descricao) + "<small>" + esc(dataBR(h.quando)) + "</small></span>" +
      '<span class="' + classe + '">' + sinal + " pts</span></li>";
  }

  function renderizarConta() {
    var cliente = clienteAtual();
    $("minha-conta").hidden = !cliente;
    if (!cliente) return;
    var cfg = estado.config;
    var nivel = C.nivelAtual(cliente.totalAcumulado, cfg);
    $("conta-nome").textContent = "Olá, " + cliente.nome.split(/\s+/)[0] + " 👋";
    $("conta-whats").textContent = cliente.whatsappFormatado +
      (cliente.bonusIndicacaoPendente
        ? " · bônus de indicação aguardando sua primeira compra registrada" : "");
    $("conta-nivel").textContent = "Nível " + nivel.atual.nome;
    $("conta-saldo").textContent = cliente.pontos;
    $("conta-total").textContent = cliente.totalAcumulado;
    var faltamPremio = cfg.premio.custoPontos - cliente.pontos;
    $("conta-faltam-premio").textContent = faltamPremio > 0 ? faltamPremio + " pts" : "liberado 🎁";
    $("conta-progresso-bar").style.width = nivel.progresso + "%";
    $("conta-progresso-texto").textContent = nivel.proximo
      ? "Faltam " + nivel.faltam + " pontos ganhos para o nível " + nivel.proximo.nome +
        " (o nível conta o total já ganho e não cai ao resgatar)."
      : "Você está no nível máximo do clube. 🏆";
    $("conta-codigo").textContent = cliente.codigoIndicacao;
    $("btn-indicar-whats").href = "https://wa.me/?text=" + encodeURIComponent(C.mensagemIndicacao({
      nomeNegocio: cfg.nomeNegocio, codigoIndicacao: cliente.codigoIndicacao,
      bonusIndicado: cfg.bonusIndicado
    }));
    var hist = C.historicoDoCliente(estado, cliente.id);
    $("conta-historico").innerHTML = hist.length
      ? hist.map(itemHistorico).join("")
      : "<li><span>Nenhuma movimentação ainda. Faça sua primeira compra para juntar pontos.</span></li>";
  }

  /* ---------- painel do dono ---------- */

  function opcoesClientes(select) {
    var atual = select.value;
    select.innerHTML = estado.clientes.length
      ? estado.clientes.map(function (c) {
          return '<option value="' + esc(c.id) + '">' + esc(c.nome) + " — " +
            esc(c.whatsappFormatado) + " (" + c.pontos + " pts)</option>";
        }).join("")
      : '<option value="">Nenhum cliente cadastrado ainda</option>';
    if (atual && C.buscarCliente(estado, atual)) select.value = atual;
  }

  function renderizarPainel() {
    var r = C.resumoPainel(estado);
    $("st-clientes").textContent = r.totalClientes;
    $("st-pontos").textContent = r.pontosCirculacao;
    $("st-resgates").textContent = r.resgatesPendentes;
    $("st-indicacoes").textContent = r.indicacoesPendentes;
    $("st-avaliacoes").textContent = r.avaliacoesSolicitadas;
    $("st-nota-media").textContent = r.notaMediaInterna == null ? "—" : String(r.notaMediaInterna).replace(".", ",") + " ★";

    opcoesClientes($("compra-cliente"));
    opcoesClientes($("msg-cliente"));
    atualizarPreviaCompra();
    atualizarMensagem();

    var pendentes = estado.resgates.filter(function (x) { return x.status === "pendente"; });
    $("resgates-pendentes").innerHTML = pendentes.length
      ? pendentes.map(function (x) {
          var c = C.buscarCliente(estado, x.clienteId);
          return "<li><span><strong>" + esc(x.codigo) + "</strong> — " + esc(x.premio) +
            "<small>" + esc(c ? c.nome : "") + " · " + esc(dataBR(x.quando)) + "</small></span>" +
            '<span class="etiqueta etiqueta-pendente">aguardando</span></li>';
        }).join("")
      : "<li><span>Nenhum resgate aguardando uso.</span></li>";

    var indicacoes = estado.clientes.filter(function (c) { return c.bonusIndicacaoPendente; });
    $("indicacoes-pendentes").innerHTML = indicacoes.length
      ? indicacoes.map(function (c) {
          var indicador = C.buscarCliente(estado, c.indicadoPorId);
          return "<li><span><strong>" + esc(c.nome) + "</strong> indicado por " +
            esc(indicador ? indicador.nome : "—") +
            "<small>bônus de " + estado.config.bonusIndicado + " + " + estado.config.bonusIndicador +
            " pontos libera na primeira compra</small></span>" +
            '<button type="button" class="botao botao-contorno-escuro botao-pequeno" data-cancelar-indicacao="' +
            esc(c.id) + '">Cancelar indicação</button></li>';
        }).join("")
      : "<li><span>Nenhuma indicação pendente.</span></li>";
    document.querySelectorAll("[data-cancelar-indicacao]").forEach(function (botao) {
      botao.addEventListener("click", function () {
        var id = botao.getAttribute("data-cancelar-indicacao");
        var cliente = C.buscarCliente(estado, id);
        if (!window.confirm("Cancelar a indicação pendente de " + (cliente ? cliente.nome : "este cliente") +
          "? Nenhum ponto foi creditado ainda.")) return;
        C.cancelarIndicacaoPendente(estado, id);
        persistirERenderizar();
      });
    });

    $("clientes-tabela").innerHTML = estado.clientes.length
      ? estado.clientes.map(function (c) {
          var indicador = c.indicadoPorId ? C.buscarCliente(estado, c.indicadoPorId) : null;
          return "<tr><td><strong>" + esc(c.nome) + "</strong></td><td>" + esc(c.whatsappFormatado) +
            "</td><td>" + esc(c.codigoIndicacao) + "</td><td><strong>" + c.pontos + "</strong></td><td>" +
            c.totalAcumulado + "</td><td>" + esc(C.nivelAtual(c.totalAcumulado, estado.config).atual.nome) +
            "</td><td>" + esc(indicador ? indicador.nome : "—") + "</td><td>" +
            (c.primeiraCompraRegistrada
              ? '<span class="etiqueta etiqueta-ok">registrada</span>'
              : '<span class="etiqueta etiqueta-pendente">aguardando</span>') + "</td></tr>";
        }).join("")
      : '<tr><td colspan="8">Nenhum cliente ainda. Cadastre o primeiro no formulário acima.</td></tr>';

    $("avaliacoes-lista").innerHTML = estado.avaliacoes.length
      ? estado.avaliacoes.slice(0, 12).map(function (a) {
          var c = a.clienteId ? C.buscarCliente(estado, a.clienteId) : null;
          return "<li><span>" + "★".repeat(a.nota) + "☆".repeat(5 - a.nota) + " " +
            esc(c ? c.nome : "cliente sem cadastro") +
            (a.comentario ? "<small>“" + esc(a.comentario) + "”</small>" : "") +
            "<small>" + esc(dataBR(a.quando)) + " · link do Google oferecido</small></span></li>";
        }).join("")
      : "<li><span>Nenhuma avaliação solicitada ainda.</span></li>";

    $("historico-geral").innerHTML = estado.historico.length
      ? estado.historico.slice(0, 12).map(function (h) {
          var c = C.buscarCliente(estado, h.clienteId);
          var classe = h.pontos > 0 ? "pontos-positivo" : h.pontos < 0 ? "pontos-negativo" : "pontos-neutro";
          var sinal = h.pontos > 0 ? "+" + h.pontos : String(h.pontos);
          return "<li><span><strong>" + esc(c ? c.nome : "—") + "</strong> · " + esc(h.descricao) +
            "<small>" + esc(dataBR(h.quando)) + '</small></span><span class="' + classe + '">' + sinal + " pts</span></li>";
        }).join("")
      : "<li><span>Sem movimentações ainda.</span></li>";
  }

  function renderizarTudo() {
    renderizarConfig();
    renderizarConta();
    renderizarPainel();
  }

  /* ---------- cadastro / entrar / sair ---------- */

  $("form-cadastro").addEventListener("submit", function (evento) {
    evento.preventDefault();
    mostrar($("cad-erro"), "");
    var r = C.cadastrarCliente(estado, {
      nome: $("cad-nome").value,
      whatsapp: $("cad-whats").value,
      codigoIndicacao: $("cad-codigo").value,
      consentimento: $("cad-consent").checked
    });
    if (!r.ok) { mostrar($("cad-erro"), r.erro); return; }
    dados.clienteAtualId = r.cliente.id;
    evento.target.reset();
    persistirERenderizar();
    $("minha-conta").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  $("form-entrar").addEventListener("submit", function (evento) {
    evento.preventDefault();
    mostrar($("ent-erro"), "");
    var whats = C.validarWhatsApp($("ent-whats").value);
    if (!whats.ok) { mostrar($("ent-erro"), whats.erro); return; }
    var cliente = C.buscarPorWhatsApp(estado, whats.numero);
    if (!cliente) {
      mostrar($("ent-erro"), "Este WhatsApp ainda não está no clube. Faça o cadastro ao lado — leva menos de um minuto.");
      return;
    }
    dados.clienteAtualId = cliente.id;
    persistirERenderizar();
    $("minha-conta").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  $("btn-sair-conta").addEventListener("click", function () {
    dados.clienteAtualId = null;
    mostrar($("resgate-resultado"), "");
    mostrar($("resgate-erro"), "");
    persistirERenderizar();
  });

  /* ---------- resgate e indicação ---------- */

  $("btn-resgatar").addEventListener("click", function () {
    var cliente = clienteAtual();
    if (!cliente) return;
    mostrar($("resgate-erro"), "");
    mostrar($("resgate-resultado"), "");
    if (!window.confirm("Resgatar “" + estado.config.premio.nome + "” por " +
      estado.config.premio.custoPontos + " pontos? Seu saldo atual é de " + cliente.pontos + " pontos.")) return;
    var r = C.resgatarPremio(estado, cliente.id);
    if (!r.ok) { mostrar($("resgate-erro"), r.erro); return; }
    persistirERenderizar();
    mostrar($("resgate-resultado"),
      "🎉 Prêmio resgatado! Mostre este código no caixa: " + r.resgate.codigo +
      " (vale uma única vez). Novo saldo: " + r.cliente.pontos + " pontos.");
  });

  function copiar(texto, avisoEl, mensagem) {
    function pronto() { avisoEl.textContent = mensagem; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(pronto, function () {
        avisoEl.textContent = texto;
      });
    } else {
      avisoEl.textContent = texto;
    }
  }

  $("btn-copiar-codigo").addEventListener("click", function () {
    var cliente = clienteAtual();
    if (cliente) copiar(cliente.codigoIndicacao, $("copia-aviso"), "Código copiado: " + cliente.codigoIndicacao);
  });

  /* ---------- avaliação Google ---------- */

  var notaEscolhida = 0;
  var textosNota = {
    1: "Nota 1 — sentimos muito. Conta pra gente o que houve?",
    2: "Nota 2 — não foi bom. O que podemos melhorar?",
    3: "Nota 3 — mediano. O que faltou para ser ótimo?",
    4: "Nota 4 — que bom! O que faltou para o 5?",
    5: "Nota 5 — maravilha, obrigado! 🎉"
  };
  document.querySelectorAll(".estrela").forEach(function (botao) {
    botao.addEventListener("click", function () {
      notaEscolhida = Number(botao.getAttribute("data-nota"));
      document.querySelectorAll(".estrela").forEach(function (b) {
        var ativa = Number(b.getAttribute("data-nota")) <= notaEscolhida;
        b.classList.toggle("ativa", ativa);
        b.setAttribute("aria-pressed", ativa ? "true" : "false");
      });
      $("nota-texto").textContent = textosNota[notaEscolhida];
      mostrar($("av-erro"), "");
    });
  });

  $("form-avaliacao").addEventListener("submit", function (evento) {
    evento.preventDefault();
    mostrar($("av-erro"), "");
    var cliente = clienteAtual();
    var r = C.registrarAvaliacao(estado, {
      clienteId: cliente ? cliente.id : null,
      nota: notaEscolhida,
      comentario: $("av-comentario").value
    });
    if (!r.ok) { mostrar($("av-erro"), r.erro); return; }
    /* O link do Google aparece para QUALQUER nota — nunca filtrado. */
    $("av-resultado-texto").textContent = notaEscolhida >= 4
      ? "Obrigado pela nota " + notaEscolhida + "! Se quiser, conte essa experiência no Google também — ajuda outras pessoas a conhecerem o negócio:"
      : "Obrigado pela sinceridade (nota " + notaEscolhida + "). Seu comentário fica com o dono para corrigir o problema. E o convite é o mesmo para todo mundo: se quiser, conte sua experiência no Google também, do jeito que ela foi:";
    $("av-google-link").href = r.googleUrl;
    $("av-whats-link").href = C.montarLinkWhatsApp(estado.config.whatsappNegocio,
      "Olá! Acabei de avaliar meu atendimento com nota " + notaEscolhida + " e queria falar com vocês.");
    $("av-resultado").hidden = false;
    persistirERenderizar();
    $("av-resultado").hidden = false; /* renderizar não fecha o resultado */
  });

  /* ---------- painel: compra ---------- */

  function atualizarPreviaCompra() {
    var valor = C.parseValorBR($("compra-valor").value);
    $("compra-previa").textContent = isFinite(valor) && valor > 0
      ? C.formatarReais(valor) + " = " + C.calcularPontos(valor, estado.config) +
        " pontos (" + C.explicarArredondamento(estado.config) + ")"
      : "Regra atual: " + C.explicarArredondamento(estado.config);
  }
  $("compra-valor").addEventListener("input", atualizarPreviaCompra);

  $("form-compra").addEventListener("submit", function (evento) {
    evento.preventDefault();
    mostrar($("compra-erro"), "");
    mostrar($("compra-resultado"), "");
    var r = C.registrarCompra(estado, $("compra-cliente").value,
      $("compra-valor").value, $("compra-descricao").value);
    if (!r.ok) { mostrar($("compra-erro"), r.erro); return; }
    var texto = "✅ " + r.pontosCompra + " pontos creditados para " + r.cliente.nome +
      " (saldo: " + r.cliente.pontos + ").";
    if (r.bonusIndicado > 0 || r.bonusIndicador > 0) {
      texto += " Primeira compra de indicado: +" + r.bonusIndicado + " de bônus para " +
        r.cliente.nome + " e +" + r.bonusIndicador + " para quem indicou" +
        (r.indicador ? " (" + r.indicador.nome + ")" : "") + ".";
    }
    /* já prepara a mensagem pós-atendimento desse cliente */
    $("msg-cliente").value = r.cliente.id;
    $("msg-pontos").value = r.pontosCompra + r.bonusIndicado;
    $("compra-valor").value = "";
    $("compra-descricao").value = "";
    persistirERenderizar();
    $("msg-cliente").value = r.cliente.id;
    $("msg-pontos").value = r.pontosCompra + r.bonusIndicado;
    atualizarMensagem();
    mostrar($("compra-resultado"), texto + " A mensagem pós-atendimento já ficou pronta abaixo.");
  });

  /* ---------- painel: validar resgate ---------- */

  $("form-validar-resgate").addEventListener("submit", function (evento) {
    evento.preventDefault();
    mostrar($("val-erro"), "");
    mostrar($("val-resultado"), "");
    var r = C.validarResgate(estado, $("val-codigo").value);
    if (!r.ok) { mostrar($("val-erro"), r.erro); return; }
    $("val-codigo").value = "";
    persistirERenderizar();
    mostrar($("val-resultado"), "✅ Código " + r.resgate.codigo + " válido e baixado: “" +
      r.resgate.premio + "” para " + (r.cliente ? r.cliente.nome : "cliente") +
      ". Este código não vale de novo.");
  });

  /* ---------- painel: mensagem pós-atendimento ---------- */

  function atualizarMensagem() {
    var cliente = C.buscarCliente(estado, $("msg-cliente").value);
    var texto = C.mensagemPosAtendimento({
      nomeCliente: cliente ? cliente.nome : "",
      nomeNegocio: estado.config.nomeNegocio,
      pontosGanhos: Number($("msg-pontos").value) || 0,
      saldo: cliente ? cliente.pontos : null,
      googleUrl: estado.config.googleAvaliacaoUrl
    });
    $("msg-texto").value = texto;
    $("msg-whats-link").href = cliente
      ? C.montarLinkWhatsApp(cliente.whatsapp, texto)
      : "https://wa.me/?text=" + encodeURIComponent(texto);
  }
  $("msg-cliente").addEventListener("change", atualizarMensagem);
  $("msg-pontos").addEventListener("input", atualizarMensagem);
  $("btn-copiar-msg").addEventListener("click", function () {
    copiar($("msg-texto").value, $("msg-aviso"), "Mensagem copiada.");
  });

  /* ---------- painel: configuração, CSV, reset ---------- */

  $("form-config").addEventListener("submit", function (evento) {
    evento.preventDefault();
    mostrar($("cfg-erro"), "");
    mostrar($("cfg-resultado"), "");
    var pontosPorReal = Number(String($("cfg-pontos-real").value).replace(",", "."));
    var custo = Math.floor(Number($("cfg-premio-custo").value));
    var bonusIndicado = Math.floor(Number($("cfg-bonus-indicado").value));
    var bonusIndicador = Math.floor(Number($("cfg-bonus-indicador").value));
    var premioNome = $("cfg-premio-nome").value.trim();
    var link = C.validarLinkGoogle($("cfg-google-url").value);
    if (!isFinite(pontosPorReal) || pontosPorReal <= 0 || pontosPorReal > 100) {
      mostrar($("cfg-erro"), "Pontos por real deve ser um número maior que zero (ex.: 1 ou 0,5)."); return;
    }
    if (!premioNome || C.pareceCartao(premioNome)) {
      mostrar($("cfg-erro"), "Descreva o prêmio (sem número de cartão)."); return;
    }
    if (!isFinite(custo) || custo < 1) { mostrar($("cfg-erro"), "O custo do prêmio deve ser de pelo menos 1 ponto."); return; }
    if (bonusIndicado < 0 || bonusIndicador < 0 || !isFinite(bonusIndicado) || !isFinite(bonusIndicador)) {
      mostrar($("cfg-erro"), "Bônus de indicação não pode ser negativo."); return;
    }
    if (!link.ok) { mostrar($("cfg-erro"), link.erro); return; }
    estado.config.pontosPorReal = pontosPorReal;
    estado.config.arredondamento = $("cfg-arredondamento").value;
    estado.config.premio = { nome: premioNome, custoPontos: custo };
    estado.config.bonusIndicado = bonusIndicado;
    estado.config.bonusIndicador = bonusIndicador;
    estado.config.googleAvaliacaoUrl = link.url;
    persistirERenderizar();
    mostrar($("cfg-resultado"), "✅ Regras salvas. Nova regra: " + C.explicarArredondamento(estado.config));
  });

  $("btn-exportar-csv").addEventListener("click", function () {
    var csv = "﻿" + C.exportarCsvClientes(estado); /* BOM para o Excel ler acentos */
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "clientes-fidelidade.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  });

  $("btn-reset-demo").addEventListener("click", function () {
    if (!window.confirm("Apagar cadastros, pontos, resgates e avaliações de demonstração deste aparelho?")) return;
    dados = { estado: C.criarEstado(), clienteAtualId: null };
    estado = dados.estado;
    notaEscolhida = 0;
    $("av-resultado").hidden = true;
    persistirERenderizar();
  });

  /* ---------- início ---------- */

  renderizarTudo();
  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* segue sem cache */ });
  }
})();
