/* VoltaCerto — interface da demonstração.
 * Dados ficam só neste navegador (localStorage), com exemplos fictícios.
 * Nenhuma mensagem é enviada automaticamente: o dono confere o texto e
 * envia do próprio WhatsApp. Nenhum dado de cartão é pedido ou guardado.
 */
(function () {
  "use strict";
  var C = window.VoltaCertoCore;
  var CHAVE = "voltacerto-demo-v1";

  function hoje() { return C.paraDataISO(new Date()); }
  function esc(texto) { return C.escaparHtml(texto); }
  function el(id) { return document.getElementById(id); }

  function carregar() {
    try {
      var bruto = localStorage.getItem(CHAVE);
      if (bruto) {
        var estado = JSON.parse(bruto);
        if (estado && estado.clientes && estado.itens && estado.config) return estado;
      }
    } catch (e) { /* segue para exemplos */ }
    var novo = C.criarEstadoComExemplos(hoje());
    salvar(novo);
    return novo;
  }
  function salvar(estado) {
    try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch (e) { /* sem persistir */ }
  }

  var estado = carregar();

  function avisar(texto) {
    var aviso = el("aviso-geral");
    aviso.textContent = texto;
    aviso.hidden = !texto;
    if (texto) aviso.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  /* ---------- renderização ---------- */

  function renderEstatisticas() {
    var rel = C.relatorio(estado, hoje());
    el("estatisticas").innerHTML =
      '<div class="estatistica destaque"><strong>' + esc(C.formatarReal(rel.receitaRecuperada)) + "</strong>" +
      "<span>receita recuperada" + (rel.pagouAMensalidade ? " — já pagou a mensalidade de " + esc(C.formatarReal(rel.mensalidade)) : "") + "</span></div>" +
      '<div class="estatistica"><strong>' + rel.naFilaHoje + "</strong><span>para chamar hoje</span></div>" +
      '<div class="estatistica"><strong>' + esc(C.formatarReal(rel.potencialAberto)) + "</strong><span>em aberto na fila</span></div>" +
      '<div class="estatistica"><strong>' + rel.fechados + "</strong><span>fechamentos (" + rel.taxaFechamento + "% dos encerrados)</span></div>";
  }

  function renderFila() {
    var fila = C.filaDoDia(estado, hoje());
    if (!fila.length) {
      el("fila").innerHTML = '<div class="fila-vazia"><strong>Fila de hoje zerada 🎉</strong>' +
        "<p>Ninguém esperando retorno. Cadastre um orçamento, retorno ou pagamento abaixo e ele entra aqui na data certa.</p></div>";
      return;
    }
    el("fila").innerHTML = fila.map(function (linha) {
      var item = linha.item, cliente = linha.cliente;
      var mensagem = C.mensagemPronta(estado, item, cliente);
      return '<article class="cartao-fila tipo-' + esc(item.tipo) + '">' +
        '<div class="fila-cabecalho"><h3>' + esc(cliente.nome) + "</h3>" +
        '<span class="etiqueta">' + esc(C.TIPOS[item.tipo].icone + " " + C.TIPOS[item.tipo].rotulo) + "</span></div>" +
        '<p class="motivo">' + esc(linha.motivo) + "</p>" +
        '<p class="detalhe">WhatsApp ' + esc(cliente.whatsappExibicao) +
        (item.tentativas ? " · " + item.tentativas + (item.tentativas === 1 ? " tentativa" : " tentativas") : "") +
        (linha.atrasoDias ? " · atrasado há " + linha.atrasoDias + (linha.atrasoDias === 1 ? " dia" : " dias") : "") +
        (item.status === "respondeu" ? " · respondeu, falta fechar" : "") +
        (item.observacao ? " · " + esc(item.observacao) : "") + "</p>" +
        '<div class="mensagem">' + esc(mensagem) + "</div>" +
        '<div class="fila-acoes">' +
        '<a class="botao botao-whats" target="_blank" rel="noopener" href="' + esc(C.linkWhatsApp(cliente, mensagem)) + '">Abrir no WhatsApp</a>' +
        '<button type="button" class="botao botao-neutro" data-copiar="' + esc(item.id) + '">Copiar mensagem</button>' +
        '<button type="button" class="botao botao-neutro" data-acao="enviado" data-item="' + esc(item.id) + '">✓ Enviado</button>' +
        '<button type="button" class="botao botao-neutro" data-acao="respondeu" data-item="' + esc(item.id) + '">💬 Respondeu</button>' +
        '<button type="button" class="botao botao-fechou" data-acao="fechou" data-item="' + esc(item.id) + '">🎉 Fechou</button>' +
        '<button type="button" class="botao botao-sem" data-acao="sem_interesse" data-item="' + esc(item.id) + '">Sem interesse</button>' +
        "</div></article>";
    }).join("");
  }

  function renderProximos() {
    var proximos = C.proximosDias(estado, hoje()).slice(0, 10);
    if (!proximos.length) {
      el("proximos").innerHTML = '<p class="ajuda">Nada agendado para os próximos dias.</p>';
      return;
    }
    el("proximos").innerHTML = '<ul class="lista-simples">' + proximos.map(function (item) {
      var cliente = C.acharCliente(estado, item.clienteId) || {};
      return "<li><span>" + esc(C.TIPOS[item.tipo].icone + " " + (cliente.nome || "")) +
        " — " + esc(C.TIPOS[item.tipo].rotulo) +
        (item.valor ? " · " + esc(C.formatarReal(item.valor)) : "") + "</span>" +
        '<span class="quando">chamar em ' + esc(C.formatarDataBR(item.chamarEm)) + "</span></li>";
    }).join("") + "</ul>";
  }

  function renderRelatorio() {
    var rel = C.relatorio(estado, hoje());
    var linhas = Object.keys(C.TIPOS).map(function (tipo) {
      var d = rel.porTipo[tipo];
      return "<tr><td>" + esc(C.TIPOS[tipo].icone + " " + C.TIPOS[tipo].rotulo) + "</td>" +
        "<td>" + d.fechados + "</td><td>" + esc(C.formatarReal(d.receita)) + "</td></tr>";
    }).join("");
    el("relatorio").innerHTML =
      '<table class="tabela"><thead><tr><th>Origem</th><th>Fechamentos</th><th>Receita recuperada</th></tr></thead>' +
      "<tbody>" + linhas +
      "<tr><td><strong>Total</strong></td><td><strong>" + rel.fechados + "</strong></td>" +
      "<td><strong>" + esc(C.formatarReal(rel.receitaRecuperada)) + "</strong></td></tr></tbody></table>" +
      '<p class="ajuda">' + rel.tentativas + " mensagens marcadas como enviadas · " +
      rel.clientes + " clientes cadastrados · " + rel.optOuts + " pediram SAIR e estão fora da fila. " +
      "A mensalidade é " + esc(C.formatarReal(rel.mensalidade)) + ": " +
      (rel.pagouAMensalidade ? "a receita recuperada já passou dela." : "falta recuperar " +
        esc(C.formatarReal(rel.mensalidade - rel.receitaRecuperada)) + " para pagá-la.") + "</p>";
  }

  function renderTemplates() {
    var nicho = el("template-nicho").value || estado.config.nicho;
    var exemploEstado = C.criarEstado(Object.assign({}, estado.config, { nicho: nicho }));
    var cliente = { nome: "Maria Exemplo", whatsapp: "11987650001", whatsappExibicao: "(11) 98765-0001" };
    el("templates").innerHTML = Object.keys(C.TIPOS).map(function (tipo) {
      var item = { tipo: tipo, servico: "serviço contratado", valor: tipo === "pos_servico" ? 0 : 850 };
      return '<div class="template-cartao"><h4>' + esc(C.TIPOS[tipo].icone + " " + C.TIPOS[tipo].rotulo) + "</h4>" +
        "<p>" + esc(C.mensagemPronta(exemploEstado, item, cliente)) + "</p></div>";
    }).join("");
  }

  function renderClientes() {
    if (!estado.clientes.length) {
      el("clientes").innerHTML = '<p class="ajuda">Nenhum cliente cadastrado.</p>';
      return;
    }
    el("clientes").innerHTML = '<ul class="lista-simples">' + estado.clientes.map(function (cliente) {
      var abertos = estado.itens.filter(function (i) { return i.clienteId === cliente.id && C.estaAberto(i); }).length;
      return "<li><span><strong>" + esc(cliente.nome) + "</strong> · " + esc(cliente.whatsappExibicao) +
        (cliente.optOut ? " · pediu SAIR" : "") + " · " + abertos + (abertos === 1 ? " item aberto" : " itens abertos") + "</span>" +
        '<button type="button" class="link-botao" data-excluir-cliente="' + esc(cliente.id) + '">Excluir dados</button></li>';
    }).join("") + "</ul>";
  }

  function renderHistorico() {
    if (!estado.historico.length) {
      el("historico").innerHTML = '<p class="ajuda">Nada por aqui ainda.</p>';
      return;
    }
    var rotulos = { cadastro: "Cadastro", enviado: "Mensagem enviada", respondeu: "Respondeu", fechou: "Fechou", sem_interesse: "Sem interesse" };
    el("historico").innerHTML = '<ul class="lista-simples">' + estado.historico.slice(0, 12).map(function (h) {
      return "<li><span><strong>" + esc(rotulos[h.acao] || h.acao) + "</strong> · " + esc(h.clienteNome) +
        (h.detalhe ? " — " + esc(h.detalhe) : "") + "</span>" +
        '<span class="quando">' + esc(C.formatarDataBR(h.data)) + "</span></li>";
    }).join("") + "</ul>";
  }

  function renderTudo() {
    el("data-hoje").textContent = "· " + C.formatarDataBR(hoje());
    renderEstatisticas();
    renderFila();
    renderProximos();
    renderRelatorio();
    renderTemplates();
    renderClientes();
    renderHistorico();
  }

  /* ---------- ações ---------- */

  document.addEventListener("click", function (evento) {
    var botaoCopiar = evento.target.closest("[data-copiar]");
    if (botaoCopiar) {
      var itemCopiar = C.acharItem(estado, botaoCopiar.getAttribute("data-copiar"));
      var clienteCopiar = itemCopiar && C.acharCliente(estado, itemCopiar.clienteId);
      if (itemCopiar && clienteCopiar && navigator.clipboard) {
        navigator.clipboard.writeText(C.mensagemPronta(estado, itemCopiar, clienteCopiar))
          .then(function () { avisar("Mensagem copiada. Cole no WhatsApp do cliente e confira antes de enviar."); })
          .catch(function () { avisar("Não consegui copiar automaticamente — selecione o texto da mensagem e copie."); });
      }
      return;
    }

    var botaoExcluir = evento.target.closest("[data-excluir-cliente]");
    if (botaoExcluir) {
      var cliente = C.acharCliente(estado, botaoExcluir.getAttribute("data-excluir-cliente"));
      if (cliente && window.confirm("Excluir todos os dados de " + cliente.nome + " deste aparelho? Isso não tem volta.")) {
        C.excluirCliente(estado, cliente.id);
        salvar(estado); renderTudo();
        avisar("Dados de " + cliente.nome + " excluídos.");
      }
      return;
    }

    var botao = evento.target.closest("[data-acao]");
    if (!botao) return;
    var itemId = botao.getAttribute("data-item");
    var acao = botao.getAttribute("data-acao");
    var item = C.acharItem(estado, itemId);
    if (!item) return;
    var opcoes = { hoje: hoje() };

    if (acao === "fechou") {
      var valor = window.prompt("Fechou por quanto? (R$)", item.valor ? String(item.valor).replace(".", ",") : "");
      if (valor === null) return;
      opcoes.valorFechado = valor;
    }
    if (acao === "sem_interesse") {
      opcoes.optOut = window.confirm("O cliente pediu para não receber mais mensagens (SAIR)?\n\nOK = sim, nunca mais chamar. Cancelar = só sem interesse agora.");
    }
    var resultado = C.agir(estado, itemId, acao, opcoes);
    if (!resultado.ok) { avisar(resultado.erro); return; }
    salvar(estado); renderTudo();
    if (acao === "enviado") avisar("Marcado como enviado. Se não responder, volta para a fila em " + resultado.dias + " dias (" + C.formatarDataBR(resultado.proximaData) + ").");
    if (acao === "respondeu") avisar("Ótimo, respondeu! Se não fechar, ele volta em " + resultado.dias + " dias para você retomar.");
    if (acao === "fechou") avisar("🎉 Fechou em " + C.formatarReal(resultado.valorFechado) + " — entrou no relatório de receita recuperada.");
    if (acao === "sem_interesse") avisar(opcoes.optOut ? "Cliente fora da fila para sempre (SAIR)." : "Saiu da fila. Sem insistir.");
  });

  /* ---------- formulários ---------- */

  function preencherSelects() {
    el("campo-tipo").innerHTML = Object.keys(C.TIPOS).map(function (tipo) {
      return '<option value="' + tipo + '">' + esc(C.TIPOS[tipo].icone + " " + C.TIPOS[tipo].rotulo) + "</option>";
    }).join("");
    var nichos = Object.keys(C.NICHOS).map(function (nicho) {
      return '<option value="' + nicho + '">' + esc(C.NICHOS[nicho]) + "</option>";
    }).join("");
    el("config-nicho").innerHTML = nichos;
    el("template-nicho").innerHTML = nichos;
    el("config-nicho").value = estado.config.nicho;
    el("template-nicho").value = estado.config.nicho;
    var form = el("form-config");
    form.nomeNegocio.value = estado.config.nomeNegocio;
    form.chavePix.value = estado.config.chavePix;
    form.linkAvaliacaoGoogle.value = estado.config.linkAvaliacaoGoogle || "";
    el("form-cadastro").chamarEm.value = hoje();
  }

  el("form-cadastro").addEventListener("submit", function (evento) {
    evento.preventDefault();
    var form = evento.target;
    var erro = el("cadastro-erro");
    var resultado = C.cadastrar(estado, {
      nome: form.nome.value,
      whatsapp: form.whatsapp.value,
      tipo: form.tipo.value,
      servico: form.servico.value,
      valor: form.valor.value,
      chamarEm: form.chamarEm.value || hoje(),
      dataBase: hoje(),
      observacao: form.observacao.value,
      consentimento: form.consentimento.checked
    }, { hoje: hoje() });
    if (!resultado.ok) {
      erro.textContent = resultado.erro;
      erro.hidden = false;
      return;
    }
    erro.hidden = true;
    salvar(estado);
    form.reset();
    form.chamarEm.value = hoje();
    renderTudo();
    avisar(resultado.cliente.nome + " entrou na fila para " + C.formatarDataBR(resultado.item.chamarEm) + ".");
  });

  el("form-config").addEventListener("submit", function (evento) {
    evento.preventDefault();
    var form = evento.target;
    var erro = el("config-erro");
    var ok = el("config-resultado");
    var link = form.linkAvaliacaoGoogle.value.trim();
    if (link && !/^https:\/\/(www\.)?(google\.com|g\.page|maps\.app\.goo\.gl)\//.test(link)) {
      erro.textContent = "Use o link oficial de avaliação do Google (google.com, g.page ou maps.app.goo.gl), começando com https://.";
      erro.hidden = false; ok.hidden = true;
      return;
    }
    if (C.pareceCartao(form.chavePix.value) || C.pareceCartao(form.nomeNegocio.value)) {
      erro.textContent = "Não guarde número de cartão aqui. Pagamento é pelo Pix ou pelo link seguro da operadora.";
      erro.hidden = false; ok.hidden = true;
      return;
    }
    erro.hidden = true;
    estado.config.nomeNegocio = form.nomeNegocio.value.trim() || estado.config.nomeNegocio;
    estado.config.nicho = form.nicho.value;
    estado.config.chavePix = form.chavePix.value.trim();
    estado.config.linkAvaliacaoGoogle = link;
    el("template-nicho").value = estado.config.nicho;
    salvar(estado); renderTudo();
    ok.textContent = "Configurações salvas. As mensagens já usam o novo nome, nicho e Pix.";
    ok.hidden = false;
  });

  el("template-nicho").addEventListener("change", renderTemplates);

  el("btn-exportar").addEventListener("click", function () {
    var blob = new Blob([C.exportarCSV(estado)], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "voltacerto-fila.csv";
    a.click();
    URL.revokeObjectURL(url);
  });

  el("btn-apagar-tudo").addEventListener("click", function () {
    if (!window.confirm("Apagar todos os clientes, fila e histórico deste aparelho? Isso não tem volta.")) return;
    C.apagarTudo(estado);
    salvar(estado); renderTudo();
    avisar("Todos os dados foram apagados deste aparelho.");
  });

  preencherSelects();
  renderTudo();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* segue sem cache */ });
  }
})();
