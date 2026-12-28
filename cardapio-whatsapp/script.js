/* Cardápio WhatsApp — interface da demonstração.
 * Regras de valor ficam em cardapio-core.js. Aqui: cardápio, carrinho,
 * checkout para o WhatsApp do negócio e painel demonstrativo do dono.
 * Pedidos de teste, cupons e ajustes ficam só neste navegador (localStorage).
 */
(function () {
  "use strict";
  var core = window.CardapioCore;
  var esc = core.escaparHtml;
  var fmt = core.formatarCentavos;

  var CARDAPIO = [
    { id: "pao-alho", categoria: "Entradas", icone: "🧄", nome: "Pão de alho da brasa", descricao: "Pão crocante, pasta de alho e queijo gratinado.", precoCentavos: 1890 },
    { id: "bolinho-costela", categoria: "Entradas", icone: "🧆", nome: "Bolinho de costela (6 un.)", descricao: "Costela desfiada, mandioca e molho da casa.", precoCentavos: 3290 },
    { id: "salada-caesar", categoria: "Entradas", icone: "🥗", nome: "Salada da casa", descricao: "Folhas, tomate, parmesão e molho de mostarda e mel.", precoCentavos: 2790 },
    { id: "picanha", categoria: "Pratos da brasa", icone: "🥩", nome: "Picanha na brasa para 2", descricao: "Picanha fatiada, arroz, farofa crocante e vinagrete.", precoCentavos: 11990 },
    { id: "frango-brasa", categoria: "Pratos da brasa", icone: "🍗", nome: "Frango na brasa", descricao: "Meio frango marinado, batata rústica e maionese de alho.", precoCentavos: 5490 },
    { id: "costela", categoria: "Pratos da brasa", icone: "🍖", nome: "Costela lenta com mandioca", descricao: "Costela assada lentamente, mandioca cozida e couve.", precoCentavos: 6890 },
    { id: "peixe", categoria: "Pratos da brasa", icone: "🐟", nome: "Peixe grelhado com legumes", descricao: "Filé grelhado, legumes na brasa e arroz de limão.", precoCentavos: 6290 },
    { id: "burger-brasa", categoria: "Lanches", icone: "🍔", nome: "Burger Brasa 180g", descricao: "Blend na brasa, queijo, cebola caramelizada e maionese defumada.", precoCentavos: 3890 },
    { id: "burger-frango", categoria: "Lanches", icone: "🍔", nome: "Burger de frango crocante", descricao: "Frango empanado, alface, tomate e molho rosé da casa.", precoCentavos: 3290 },
    { id: "sanduiche-costela", categoria: "Lanches", icone: "🥪", nome: "Sanduíche de costela", descricao: "Costela desfiada, queijo coalho e rúcula no pão francês.", precoCentavos: 3590 },
    { id: "batata-rustica", categoria: "Acompanhamentos", icone: "🍟", nome: "Batata rústica com páprica", descricao: "Porção generosa com alecrim e sal grosso.", precoCentavos: 2290 },
    { id: "arroz-biro", categoria: "Acompanhamentos", icone: "🍚", nome: "Arroz biro-biro", descricao: "Arroz soltinho com ovos, bacon e cheiro-verde.", precoCentavos: 1990 },
    { id: "farofa", categoria: "Acompanhamentos", icone: "🥣", nome: "Farofa crocante da casa", descricao: "Farofa de manteiga com cebola dourada.", precoCentavos: 1290 },
    { id: "suco-laranja", categoria: "Bebidas", icone: "🍊", nome: "Suco de laranja 500 ml", descricao: "Feito na hora, sem açúcar adicionado.", precoCentavos: 1200 },
    { id: "refrigerante", categoria: "Bebidas", icone: "🥤", nome: "Refrigerante lata 350 ml", descricao: "Gelado. Informe o sabor na observação.", precoCentavos: 700 },
    { id: "agua", categoria: "Bebidas", icone: "💧", nome: "Água mineral 500 ml", descricao: "Com ou sem gás — informe na observação.", precoCentavos: 500 },
    { id: "pudim", categoria: "Sobremesas", icone: "🍮", nome: "Pudim de leite", descricao: "Pudim cremoso com calda de caramelo.", precoCentavos: 1490 },
    { id: "brownie", categoria: "Sobremesas", icone: "🍫", nome: "Brownie com sorvete", descricao: "Brownie morno, sorvete de creme e calda de chocolate.", precoCentavos: 2190 }
  ];

  var CHAVE_AJUSTES = "cardapio-whatsapp-ajustes-demo";
  var CHAVE_PEDIDOS = "cardapio-whatsapp-pedidos-demo";
  var CHAVE_CUPONS = "cardapio-whatsapp-cupons-demo";

  function ler(chave, padrao) {
    try {
      var bruto = localStorage.getItem(chave);
      return bruto ? JSON.parse(bruto) : padrao;
    } catch (e) { return padrao; }
  }
  function gravar(chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (e) { /* segue sem persistir */ }
  }

  function configAtual() {
    var config = JSON.parse(JSON.stringify(core.CONFIG_PADRAO));
    var ajustes = ler(CHAVE_AJUSTES, null);
    if (ajustes) {
      config.pedidoMinimoCentavos = ajustes.pedidoMinimoCentavos;
      config.tempoPreparoBaseMin = ajustes.tempoPreparoBaseMin;
      config.filaPedidos = ajustes.filaPedidos;
      config.bairros = ajustes.bairros;
    }
    return config;
  }

  /* Pedidos de exemplo para o painel não abrir vazio — marcados como exemplo. */
  function pedidosTeste() {
    var pedidos = ler(CHAVE_PEDIDOS, null);
    if (pedidos) return pedidos;
    pedidos = [
      { exemplo: true, quando: "Exemplo", cliente: "Cliente exemplo 1", modo: "entrega", bairro: "Centro", totalCentavos: 8051, cupom: "BEMVINDO10" },
      { exemplo: true, quando: "Exemplo", cliente: "Cliente exemplo 2", modo: "retirada", bairro: "", totalCentavos: 5490, cupom: "" },
      { exemplo: true, quando: "Exemplo", cliente: "Cliente exemplo 3", modo: "entrega", bairro: "Vila Nova", totalCentavos: 12380, cupom: "" }
    ];
    gravar(CHAVE_PEDIDOS, pedidos);
    return pedidos;
  }

  var carrinho = {}; /* id -> { qtd, obs } */
  var categoriaAtiva = "Todas";
  var cupomAplicado = "";

  function el(id) { return document.getElementById(id); }

  function linhasCarrinho() {
    return Object.keys(carrinho).map(function (id) {
      var item = CARDAPIO.find(function (i) { return i.id === id; });
      return {
        id: id, nome: item.nome, precoCentavos: item.precoCentavos,
        qtd: carrinho[id].qtd, obs: carrinho[id].obs || ""
      };
    }).filter(function (l) { return l.qtd > 0; });
  }

  function modoAtual() {
    var marcado = document.querySelector('input[name="modo"]:checked');
    return marcado ? marcado.value : "entrega";
  }
  function pagamentoAtual() {
    var marcado = document.querySelector('input[name="pagamento"]:checked');
    return marcado ? marcado.value : "pix";
  }

  function calculoAtual() {
    var whatsapp = core.validarWhatsApp(el("cliente-whatsapp").value);
    var jaUsou = whatsapp.ok &&
      core.cupomJaUsado(ler(CHAVE_CUPONS, []), cupomAplicado, whatsapp.digitos);
    return core.calcularPedido({
      config: configAtual(),
      linhas: linhasCarrinho(),
      modo: modoAtual(),
      bairro: el("bairro").value,
      cupomCodigo: cupomAplicado,
      cupomJaUsou: jaUsou
    });
  }

  /* ---------- cardápio ---------- */

  function renderCategorias() {
    var categorias = ["Todas"].concat(CARDAPIO.map(function (i) { return i.categoria; })
      .filter(function (c, indice, lista) { return lista.indexOf(c) === indice; }));
    el("categorias").innerHTML = categorias.map(function (c) {
      return '<button type="button" class="categoria-chip" data-categoria="' + esc(c) +
        '" aria-pressed="' + (c === categoriaAtiva) + '">' + esc(c) + "</button>";
    }).join("");
    el("categorias").querySelectorAll("[data-categoria]").forEach(function (botao) {
      botao.addEventListener("click", function () {
        categoriaAtiva = botao.getAttribute("data-categoria");
        renderCategorias();
        renderCardapio();
      });
    });
  }

  function renderCardapio() {
    var termo = el("busca").value;
    var visiveis = core.buscarItens(CARDAPIO, termo).filter(function (item) {
      return categoriaAtiva === "Todas" || item.categoria === categoriaAtiva;
    });
    var grupos = {};
    visiveis.forEach(function (item) {
      (grupos[item.categoria] = grupos[item.categoria] || []).push(item);
    });
    el("cardapio").innerHTML = Object.keys(grupos).map(function (categoria) {
      return '<h3 class="categoria-titulo">' + esc(categoria) + '</h3><div class="grade-itens">' +
        grupos[categoria].map(function (item) {
          var noCarrinho = carrinho[item.id] ? carrinho[item.id].qtd : 0;
          return '<article class="item"><div class="item-icone" aria-hidden="true">' + item.icone +
            "</div><h4>" + esc(item.nome) + "</h4><p>" + esc(item.descricao) + "</p>" +
            '<div class="item-rodape"><span class="preco">' + fmt(item.precoCentavos) + "</span>" +
            '<button type="button" class="botao botao-principal" data-adicionar="' + esc(item.id) + '">' +
            (noCarrinho ? "Adicionar mais (" + noCarrinho + " no pedido)" : "Adicionar") +
            "</button></div></article>";
        }).join("") + "</div>";
    }).join("");
    el("cardapio-vazio").hidden = visiveis.length > 0;
    el("cardapio").querySelectorAll("[data-adicionar]").forEach(function (botao) {
      botao.addEventListener("click", function () {
        var id = botao.getAttribute("data-adicionar");
        if (!carrinho[id]) carrinho[id] = { qtd: 0, obs: "" };
        carrinho[id].qtd++;
        atualizar();
      });
    });
  }

  /* ---------- carrinho e resumo ---------- */

  function renderCarrinho() {
    var linhas = linhasCarrinho();
    if (!linhas.length) {
      el("carrinho").innerHTML = '<p class="vazio">Seu pedido está vazio. ' +
        "Adicione itens do cardápio acima — dá para escrever observação em cada item " +
        "(ex.: sem cebola, ponto da carne).</p>";
      return;
    }
    el("carrinho").innerHTML = linhas.map(function (l) {
      return '<div class="linha-carrinho"><div class="linha-topo"><strong>' + esc(l.nome) +
        "</strong><span>" + fmt(l.precoCentavos * l.qtd) + "</span></div>" +
        '<div class="linha-topo"><span class="quantidade">' +
        '<button type="button" data-diminuir="' + esc(l.id) + '" aria-label="Diminuir">−</button>' +
        "<strong>" + l.qtd + "</strong>" +
        '<button type="button" data-aumentar="' + esc(l.id) + '" aria-label="Aumentar">+</button></span>' +
        '<button type="button" class="remover" data-remover="' + esc(l.id) + '">Remover item</button></div>' +
        '<label class="linha-obs">Observação deste item' +
        '<input type="text" data-obs="' + esc(l.id) + '" value="' + esc(l.obs) +
        '" placeholder="Ex.: sem cebola, ao ponto, molho à parte"></label></div>';
    }).join("");
    el("carrinho").querySelectorAll("[data-aumentar]").forEach(function (b) {
      b.addEventListener("click", function () { carrinho[b.getAttribute("data-aumentar")].qtd++; atualizar(); });
    });
    el("carrinho").querySelectorAll("[data-diminuir]").forEach(function (b) {
      b.addEventListener("click", function () {
        var id = b.getAttribute("data-diminuir");
        carrinho[id].qtd--;
        if (carrinho[id].qtd <= 0) delete carrinho[id];
        atualizar();
      });
    });
    el("carrinho").querySelectorAll("[data-remover]").forEach(function (b) {
      b.addEventListener("click", function () { delete carrinho[b.getAttribute("data-remover")]; atualizar(); });
    });
    el("carrinho").querySelectorAll("[data-obs]").forEach(function (entrada) {
      entrada.addEventListener("input", function () {
        carrinho[entrada.getAttribute("data-obs")].obs = entrada.value;
      });
    });
  }

  function renderBairros() {
    var config = configAtual();
    var atual = el("bairro").value;
    el("bairro").innerHTML = '<option value="">Escolha seu bairro…</option>' +
      config.bairros.map(function (b) {
        return '<option value="' + esc(b.nome) + '">' + esc(b.nome) + " — taxa " +
          fmt(b.taxaCentavos) + " · cerca de " + b.tempoEntregaMin + " min de entrega</option>";
      }).join("");
    if (atual) el("bairro").value = atual;
    el("vantagem-minimo").textContent =
      "Pedido mínimo de " + fmt(config.pedidoMinimoCentavos) + " em produtos";
  }

  function renderPagamento() {
    var config = configAtual();
    if (pagamentoAtual() === "pix") {
      el("pagamento-info").innerHTML =
        "<strong>Pix do negócio:</strong> " + esc(config.pixChave) +
        "<br>Recebedor: " + esc(config.pixNomeRecebedor) +
        "<br>Confira nome e valor antes de confirmar no seu banco. " +
        "Envie o comprovante na conversa do WhatsApp." +
        ' <button type="button" class="botao botao-claro" id="copiar-pix">Copiar chave Pix</button>';
      el("copiar-pix").addEventListener("click", function () {
        if (navigator.clipboard) navigator.clipboard.writeText(config.pixChave);
        el("copiar-pix").textContent = "Chave copiada";
      });
    } else {
      el("pagamento-info").innerHTML = config.linkOperadora
        ? '<strong>Link seguro da operadora:</strong> <a href="' + esc(config.linkOperadora) +
          '" target="_blank" rel="noopener">abrir página de pagamento da operadora</a>. ' +
          "É só lá que os dados do cartão são informados."
        : "<strong>Link seguro da operadora:</strong> o restaurante envia o link de " +
          "pagamento na conversa do WhatsApp. É só na página da operadora que os " +
          "dados do cartão são informados — nunca nesta página nem na conversa.";
    }
  }

  function renderResumo() {
    var config = configAtual();
    var calculo = calculoAtual();
    var modo = modoAtual();
    el("bloco-entrega").hidden = modo === "retirada";
    var linhasResumo = [
      '<div class="resumo-linha"><span>Subtotal (produtos)</span><span>' + fmt(calculo.subtotalCentavos) + "</span></div>"
    ];
    if (calculo.descontoCentavos > 0) {
      linhasResumo.push('<div class="resumo-linha desconto"><span>Cupom ' +
        esc(cupomAplicado.toUpperCase()) + "</span><span>−" + fmt(calculo.descontoCentavos) + "</span></div>");
    }
    if (modo === "retirada") {
      linhasResumo.push('<div class="resumo-linha"><span>Retirada no balcão</span><span>grátis</span></div>');
    } else if (calculo.taxaCentavos !== null) {
      linhasResumo.push('<div class="resumo-linha"><span>Taxa de entrega (' +
        esc(el("bairro").value) + ")</span><span>" + fmt(calculo.taxaCentavos) + "</span></div>");
    } else {
      linhasResumo.push('<div class="resumo-linha"><span>Taxa de entrega</span><span>escolha o bairro</span></div>');
    }
    linhasResumo.push('<div class="resumo-linha resumo-total"><span>Total</span><span>' +
      (calculo.totalCentavos === null ? "—" : fmt(calculo.totalCentavos)) + "</span></div>");
    if (calculo.tempo.totalMin !== null && calculo.linhas.length) {
      linhasResumo.push('<div class="resumo-linha"><span>Tempo estimado</span><span>cerca de ' +
        calculo.tempo.totalMin + " min (" + calculo.tempo.preparoMin + " de preparo" +
        (modo === "retirada" ? ", para retirar" : " + " + calculo.tempo.entregaMin + " de entrega") +
        ")</span></div>");
    }
    el("resumo").innerHTML = linhasResumo.join("");

    var progresso = el("minimo-progresso");
    if (calculo.linhas.length && !calculo.minimoOk) {
      progresso.hidden = false;
      var pct = Math.min(100, Math.round(calculo.subtotalCentavos / config.pedidoMinimoCentavos * 100));
      el("minimo-barra-preenchida").style.width = pct + "%";
      el("minimo-texto").textContent = "Faltam " + fmt(calculo.faltaMinimoCentavos) +
        " em produtos para o pedido mínimo de " + fmt(config.pedidoMinimoCentavos) + ".";
    } else {
      progresso.hidden = true;
    }

    var qtdItens = calculo.linhas.reduce(function (s, l) { return s + l.qtd; }, 0);
    el("barra-carrinho").hidden = qtdItens === 0;
    el("barra-carrinho-texto").textContent = qtdItens + (qtdItens === 1 ? " item" : " itens") +
      " · " + fmt(calculo.subtotalCentavos) + " em produtos";
    el("enviar-pedido").disabled = !calculo.podeEnviar;
  }

  function atualizar() {
    renderCardapio();
    renderCarrinho();
    renderResumo();
  }

  /* ---------- checkout ---------- */

  function erroCheckout(texto) {
    el("checkout-erro").textContent = texto;
    el("checkout-erro").hidden = !texto;
  }

  el("aplicar-cupom").addEventListener("click", function () {
    cupomAplicado = el("cupom").value.trim();
    var calculo = calculoAtual();
    el("cupom-ajuda").textContent = !cupomAplicado
      ? "10% de desconto nos produtos, até R$ 15,00, uma vez por WhatsApp."
      : (calculo.cupomAplicado
        ? "Cupom aplicado: −" + fmt(calculo.descontoCentavos) + " neste pedido."
        : (calculo.cupomMotivo || "Adicione itens e informe seu WhatsApp para validar o cupom."));
    renderResumo();
  });

  el("checkout").addEventListener("submit", function (evento) {
    evento.preventDefault();
    erroCheckout("");
    var config = configAtual();
    var calculo = calculoAtual();
    var nome = el("cliente-nome").value.trim();
    var whatsapp = core.validarWhatsApp(el("cliente-whatsapp").value);
    var modo = modoAtual();
    var endereco = el("endereco").value.trim();
    var observacao = el("observacao-geral").value.trim();

    if (!calculo.podeEnviar) { erroCheckout(calculo.erros[0]); return; }
    if (nome.length < 2) { erroCheckout("Informe seu nome para a cozinha identificar o pedido."); return; }
    if (!whatsapp.ok) { erroCheckout(whatsapp.motivo); return; }
    if (modo === "entrega" && endereco.length < 8) {
      erroCheckout("Informe o endereço completo para a entrega."); return;
    }
    var textos = [nome, endereco, observacao].concat(
      calculo.linhas.map(function (l) { return l.obs || ""; }));
    for (var i = 0; i < textos.length; i++) {
      var conferencia = core.validarTextoLivre(textos[i], "nome, endereço ou observação");
      if (!conferencia.ok) { erroCheckout(conferencia.motivo); return; }
    }

    var mensagem = core.montarMensagemPedido({
      negocioNome: config.negocioNome,
      clienteNome: nome,
      whatsappFormatado: whatsapp.formatado,
      calculo: calculo,
      modo: modo,
      bairro: el("bairro").value,
      endereco: endereco,
      pagamento: pagamentoAtual(),
      cupomCodigo: cupomAplicado,
      observacaoGeral: observacao
    });

    /* Registro demonstrativo local: pedido de teste + uso do cupom. */
    var pedidos = pedidosTeste();
    pedidos.unshift({
      exemplo: false, quando: new Date().toLocaleString("pt-BR"), cliente: nome,
      modo: modo, bairro: modo === "entrega" ? el("bairro").value : "",
      totalCentavos: calculo.totalCentavos,
      cupom: calculo.cupomAplicado ? cupomAplicado.toUpperCase() : ""
    });
    gravar(CHAVE_PEDIDOS, pedidos.slice(0, 30));
    if (calculo.cupomAplicado) {
      gravar(CHAVE_CUPONS, core.registrarUsoCupom(
        ler(CHAVE_CUPONS, []), cupomAplicado, whatsapp.digitos));
    }
    renderPainel();
    window.open(core.linkWhatsApp(config.whatsappNegocio, mensagem), "_blank", "noopener");
  });

  /* ---------- painel do dono ---------- */

  function renderPainel() {
    var pedidos = pedidosTeste();
    var cupons = ler(CHAVE_CUPONS, []);
    var faturamento = pedidos.reduce(function (s, p) { return s + p.totalCentavos; }, 0);
    el("estatisticas").innerHTML =
      '<div class="estatistica"><strong>' + pedidos.length + "</strong>pedidos de teste</div>" +
      '<div class="estatistica"><strong>' + fmt(faturamento) + "</strong>em pedidos de teste</div>" +
      '<div class="estatistica"><strong>' + fmt(core.ticketMedioCentavos(pedidos)) + "</strong>ticket médio</div>" +
      '<div class="estatistica"><strong>' + cupons.length + "</strong>cupons de primeira compra usados</div>";
    el("pedidos-teste").innerHTML = pedidos.length
      ? '<ul class="lista-simples">' + pedidos.slice(0, 10).map(function (p) {
          return "<li><span>" + esc(p.cliente) + " · " +
            (p.modo === "retirada" ? "retirada" : "entrega em " + esc(p.bairro)) +
            (p.cupom ? " · cupom " + esc(p.cupom) : "") +
            "</span><span>" + fmt(p.totalCentavos) + " <small>(" + esc(p.quando) + ")</small></span></li>";
        }).join("") + "</ul>"
      : '<p class="vazio">Nenhum pedido de teste ainda.</p>';
    el("cupons-usados").innerHTML = cupons.length
      ? '<ul class="lista-simples">' + cupons.slice(0, 10).map(function (c) {
          var mascarado = "…" + String(c.whatsapp).slice(-4);
          return "<li><span>" + esc(c.codigo) + " · WhatsApp final " + esc(mascarado) +
            "</span><small>" + esc(new Date(c.quando).toLocaleString("pt-BR")) + "</small></li>";
        }).join("") + "</ul>"
      : '<p class="vazio">Nenhum cupom usado ainda nesta demonstração.</p>';

    var config = configAtual();
    el("ajuste-minimo").value = (config.pedidoMinimoCentavos / 100).toFixed(2).replace(".", ",");
    el("ajuste-preparo").value = config.tempoPreparoBaseMin;
    el("ajuste-fila").value = config.filaPedidos;
    el("ajustes-bairros").innerHTML = config.bairros.map(function (b, indice) {
      return '<div class="bairro-ajuste"><strong>' + esc(b.nome) + "</strong>" +
        '<label class="campo">Taxa (R$)<input type="text" inputmode="decimal" data-bairro-taxa="' +
        indice + '" value="' + (b.taxaCentavos / 100).toFixed(2).replace(".", ",") + '"></label>' +
        '<label class="campo">Entrega (min)<input type="number" min="1" max="240" data-bairro-tempo="' +
        indice + '" value="' + b.tempoEntregaMin + '"></label></div>';
    }).join("");
  }

  el("form-ajustes").addEventListener("submit", function (evento) {
    evento.preventDefault();
    var config = configAtual();
    var ajustes = {
      pedidoMinimoCentavos: core.reaisParaCentavos(el("ajuste-minimo").value),
      tempoPreparoBaseMin: Number(el("ajuste-preparo").value),
      filaPedidos: Number(el("ajuste-fila").value),
      bairros: config.bairros.map(function (b, indice) {
        return {
          nome: b.nome,
          taxaCentavos: core.reaisParaCentavos(
            document.querySelector('[data-bairro-taxa="' + indice + '"]').value),
          tempoEntregaMin: Number(
            document.querySelector('[data-bairro-tempo="' + indice + '"]').value)
        };
      })
    };
    if (ajustes.pedidoMinimoCentavos === null) ajustes.pedidoMinimoCentavos = -1;
    ajustes.bairros.forEach(function (b) { if (b.taxaCentavos === null) b.taxaCentavos = -1; });
    var conferencia = core.validarAjustes(ajustes);
    el("ajustes-erro").hidden = conferencia.ok;
    el("ajustes-sucesso").hidden = true;
    if (!conferencia.ok) {
      el("ajustes-erro").textContent = conferencia.erros.join(" ");
      return;
    }
    gravar(CHAVE_AJUSTES, ajustes);
    renderBairros();
    renderResumo();
    renderPainel();
    el("ajustes-sucesso").textContent =
      "Ajustes salvos nesta demonstração: pedido mínimo, taxas e tempos já valem no cardápio acima.";
    el("ajustes-sucesso").hidden = false;
  });

  el("restaurar-demo").addEventListener("click", function () {
    localStorage.removeItem(CHAVE_AJUSTES);
    localStorage.removeItem(CHAVE_PEDIDOS);
    localStorage.removeItem(CHAVE_CUPONS);
    cupomAplicado = "";
    el("cupom").value = "";
    renderBairros();
    atualizar();
    renderPainel();
  });

  /* ---------- ligação dos eventos ---------- */

  el("busca").addEventListener("input", renderCardapio);
  ["cliente-whatsapp"].forEach(function (id) {
    el(id).addEventListener("input", renderResumo);
  });
  el("bairro").addEventListener("change", renderResumo);
  document.querySelectorAll('input[name="modo"]').forEach(function (radio) {
    radio.addEventListener("change", renderResumo);
  });
  document.querySelectorAll('input[name="pagamento"]').forEach(function (radio) {
    radio.addEventListener("change", renderPagamento);
  });

  renderCategorias();
  renderBairros();
  renderPagamento();
  atualizar();
  renderPainel();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* segue sem cache */ });
  }
})();
