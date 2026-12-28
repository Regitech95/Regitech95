/* Agenda Anti-Falta — interface demonstrativa.
 * Reaproveita o desenho das demos de barbearia, salão e estética:
 * agenda da semana por profissional, pagar agora (sinal) ou no dia,
 * área do dono protegida e pagamento sem guardar cartão.
 * Nesta demonstração as reservas ficam só neste navegador. Num negócio
 * real, agenda, lembretes e confirmação de pagamento rodam no servidor. */
(function () {
  "use strict";
  var core = window.AgendaCore;
  var NEGOCIO = "Studio Vitta";
  var CHAVE_RESERVAS = "agenda-anti-falta:reservas";
  var CHAVE_CONFIG = "agenda-anti-falta:config";

  var NICHOS = {
    barbearia: {
      rotulo: "Barbearia",
      servicos: [
        { id: "corte", nome: "Corte", precoCentavos: 6000, duracaoMin: 45 },
        { id: "barba", nome: "Barba desenhada", precoCentavos: 4500, duracaoMin: 30 },
        { id: "combo", nome: "Corte + barba", precoCentavos: 9500, duracaoMin: 75 },
        { id: "avaliacao", nome: "Avaliação do estilo", precoCentavos: 0, duracaoMin: 15 }
      ],
      profissionais: [
        { id: "rafa", nome: "Rafa", detalhe: "Degradê e barba" },
        { id: "leo", nome: "Léo", detalhe: "Clássico e social" },
        { id: "gui", nome: "Gui", detalhe: "Navalhado e pigmentação" }
      ]
    },
    salao: {
      rotulo: "Salão",
      servicos: [
        { id: "escova", nome: "Escova modelada", precoCentavos: 9000, duracaoMin: 60 },
        { id: "corte-fem", nome: "Corte feminino", precoCentavos: 12000, duracaoMin: 60 },
        { id: "coloracao", nome: "Coloração completa", precoCentavos: 28000, duracaoMin: 150 },
        { id: "manicure", nome: "Manicure + pedicure", precoCentavos: 7000, duracaoMin: 60 }
      ],
      profissionais: [
        { id: "livia", nome: "Lívia", detalhe: "Cor e mechas" },
        { id: "bia", nome: "Bia", detalhe: "Corte e escova" },
        { id: "carol", nome: "Carol", detalhe: "Unhas e design" }
      ]
    },
    estetica: {
      rotulo: "Estética",
      servicos: [
        { id: "limpeza", nome: "Limpeza de pele", precoCentavos: 16000, duracaoMin: 75 },
        { id: "sobrancelha", nome: "Design de sobrancelha", precoCentavos: 5500, duracaoMin: 30 },
        { id: "drenagem", nome: "Drenagem linfática", precoCentavos: 18000, duracaoMin: 60 },
        { id: "avaliacao-est", nome: "Avaliação gratuita", precoCentavos: 0, duracaoMin: 20 }
      ],
      profissionais: [
        { id: "maya", nome: "Maya", detalhe: "Pele e protocolos faciais" },
        { id: "sara", nome: "Sara", detalhe: "Sobrancelha e cílios" },
        { id: "julia", nome: "Júlia", detalhe: "Corporal e drenagem" }
      ]
    }
  };

  var estado = { nicho: "barbearia", servicoId: null, profissionalId: null, data: null, horario: null, semanaOffset: 0 };

  function $(id) { return document.getElementById(id); }
  function lerReservas() {
    try { var r = JSON.parse(localStorage.getItem(CHAVE_RESERVAS) || "[]"); return Array.isArray(r) ? r : []; }
    catch (e) { return []; }
  }
  function salvarReservas(r) { localStorage.setItem(CHAVE_RESERVAS, JSON.stringify(r)); }
  function lerConfig() {
    try { return core.normalizarConfig(JSON.parse(localStorage.getItem(CHAVE_CONFIG) || "{}")); }
    catch (e) { return core.normalizarConfig({}); }
  }
  function nicho() { return NICHOS[estado.nicho]; }
  function servico() { return nicho().servicos.find(function (s) { return s.id === estado.servicoId; }) || null; }
  function profissional() { return nicho().profissionais.find(function (p) { return p.id === estado.profissionalId; }) || null; }

  /* Ocupados fictícios determinísticos, como nas demos: o mesmo estado ao
   * recarregar, agenda diferente por profissional. */
  function ocupadoDemo(profId, dataIso, horario) {
    var texto = profId + "|" + dataIso + "|" + horario, h = 0;
    for (var i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) >>> 0;
    return h % 4 === 0;
  }

  function horariosDoDia(data) {
    var dia = data.getDay();
    if (dia === 0) return null; // domingo fechado
    var fim = dia === 6 ? 14 : 19;
    var lista = [];
    for (var h = 9; h < fim; h++) { lista.push(pad(h) + ":00"); lista.push(pad(h) + ":30"); }
    return lista;
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function iso(data) { return data.getFullYear() + "-" + pad(data.getMonth() + 1) + "-" + pad(data.getDate()); }
  function inicioSemana(offset) {
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    var segunda = new Date(hoje);
    segunda.setDate(hoje.getDate() - ((hoje.getDay() + 6) % 7) + offset * 7);
    return segunda;
  }

  function desenharOpcoes() {
    $("lista-servicos").innerHTML = nicho().servicos.map(function (s) {
      return '<button type="button" class="opcao" data-servico="' + s.id + '" aria-pressed="' + (estado.servicoId === s.id) + '">' +
        "<strong>" + core.escaparHtml(s.nome) + '</strong><span class="preco">' +
        (s.precoCentavos ? core.formatarReais(s.precoCentavos) : "Grátis") + "</span> " +
        "<small>· " + s.duracaoMin + " min</small></button>";
    }).join("");
    $("lista-profissionais").innerHTML = nicho().profissionais.map(function (p) {
      return '<button type="button" class="opcao" data-profissional="' + p.id + '" aria-pressed="' + (estado.profissionalId === p.id) + '">' +
        "<strong>" + core.escaparHtml(p.nome) + "</strong><small>" + core.escaparHtml(p.detalhe) + "</small></button>";
    }).join("");
    document.querySelectorAll("[data-servico]").forEach(function (b) {
      b.addEventListener("click", function () { estado.servicoId = b.getAttribute("data-servico"); desenharTudo(); });
    });
    document.querySelectorAll("[data-profissional]").forEach(function (b) {
      b.addEventListener("click", function () {
        estado.profissionalId = b.getAttribute("data-profissional");
        estado.data = null; estado.horario = null; desenharTudo();
      });
    });
  }

  function desenharSemana() {
    var segunda = inicioSemana(estado.semanaOffset);
    var domingo = new Date(segunda); domingo.setDate(segunda.getDate() + 6);
    $("semana-rotulo").textContent = segunda.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) +
      " a " + domingo.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
    $("semana-anterior").disabled = estado.semanaOffset <= 0;
    $("semana-proxima").disabled = estado.semanaOffset >= 4;

    var reservas = lerReservas();
    var prof = profissional();
    var agora = new Date();
    var html = "";
    for (var i = 0; i < 7; i++) {
      var data = new Date(segunda); data.setDate(segunda.getDate() + i);
      var dataIso = iso(data);
      var horarios = horariosDoDia(data);
      html += '<div class="dia"><h4>' + data.toLocaleDateString("pt-BR", { weekday: "short" }) +
        "<small>" + data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) + "</small></h4>";
      if (!horarios) { html += '<p class="fechado">Fechado</p></div>'; continue; }
      if (!prof) { html += '<p class="fechado">Escolha o profissional</p></div>'; continue; }
      horarios.forEach(function (horario) {
        var quando = new Date(dataIso + "T" + horario + ":00");
        var passou = quando <= agora;
        var duracao = servico() ? servico().duracaoMin : 30;
        var conflito = core.haConflito(reservas, {
          id: "candidata", profissionalId: prof.id, data: dataIso, horario: horario, duracaoMin: duracao
        });
        var ocupado = conflito || ocupadoDemo(prof.id, dataIso, horario);
        var escolhido = estado.data === dataIso && estado.horario === horario;
        html += '<button type="button" class="horario" data-data="' + dataIso + '" data-horario="' + horario + '"' +
          ' aria-pressed="' + escolhido + '"' + (passou || ocupado ? " disabled" : "") + ">" + horario + "</button>";
      });
      html += "</div>";
    }
    $("grade-semana").innerHTML = html;
    document.querySelectorAll(".horario:not(:disabled)").forEach(function (b) {
      b.addEventListener("click", function () {
        estado.data = b.getAttribute("data-data");
        estado.horario = b.getAttribute("data-horario");
        desenharTudo();
      });
    });
  }

  function desenharResumo() {
    var s = servico(), p = profissional(), cfg = lerConfig();
    if (!s || !p || !estado.data || !estado.horario) {
      $("resumo-corpo").textContent = "Escolha serviço, profissional e horário.";
      return;
    }
    var sinal = core.calcularSinal(s.precoCentavos, cfg);
    $("resumo-corpo").innerHTML = "<table>" +
      "<tr><td>Serviço</td><td>" + core.escaparHtml(s.nome) + " · " + s.duracaoMin + " min</td></tr>" +
      "<tr><td>Profissional</td><td>" + core.escaparHtml(p.nome) + "</td></tr>" +
      "<tr><td>Quando</td><td>" + estado.data.split("-").reverse().join("/") + " às " + estado.horario + "</td></tr>" +
      "<tr><td>Valor do serviço</td><td>" + core.formatarReais(s.precoCentavos) + "</td></tr>" +
      '<tr class="destaque"><td>Sinal para garantir</td><td>' + core.formatarReais(sinal) + "</td></tr>" +
      "<tr><td>Restante no dia</td><td>" + core.formatarReais(s.precoCentavos - sinal) + "</td></tr></table>" +
      "<p>O sinal é abatido no atendimento. Remarque até " + cfg.remarcarAteHorasAntes +
      "h antes e ele vira crédito. Lembrete " + cfg.lembretesHorasAntes.join("h e ") + "h antes.</p>";
  }

  function desenharPainel() {
    var reservas = lerReservas();
    var hoje = iso(new Date());
    var r = core.resumoDoDia(reservas, hoje);
    $("cartoes-resumo").innerHTML =
      '<div class="cartao"><b>' + r.confirmados + "</b><span>confirmados hoje</span></div>" +
      '<div class="cartao"><b>' + r.aguardandoSinal + "</b><span>aguardando sinal</span></div>" +
      '<div class="cartao"><b>' + core.formatarReais(r.sinalRecebidoCentavos) + "</b><span>sinal já garantido hoje</span></div>" +
      '<div class="cartao"><b>' + core.formatarReais(r.aReceberCentavos) + "</b><span>a receber no atendimento</span></div>";

    if (!reservas.length) {
      $("lista-reservas").innerHTML = "<p>Nenhuma reserva de teste ainda. Faça um agendamento acima e ele aparece aqui.</p>";
      return;
    }
    $("lista-reservas").innerHTML = reservas.slice().reverse().map(function (res) {
      var lembrete = core.mensagemLembrete(res, NEGOCIO);
      return '<article class="reserva"><strong>' + core.escaparHtml(res.cliente) + "</strong> · " +
        core.escaparHtml(res.servico) + " com " + core.escaparHtml(res.profissional) + " · " +
        res.data.split("-").reverse().join("/") + " às " + res.horario +
        ' · <span class="status ' + res.status + '">' +
        (res.status === "confirmado" ? "sinal pago (demo)" : res.status === "aguardando-sinal" ? "aguardando sinal" : res.status) +
        "</span><br>Sinal " + core.formatarReais(res.sinalCentavos) + " de " + core.formatarReais(res.precoCentavos) +
        '<br><button type="button" class="botao" data-lembrete="' + res.id + '">Copiar lembrete</button>' +
        '<button type="button" class="botao" data-cancelar="' + res.id + '">Cancelar reserva</button>' +
        '<span hidden data-texto-lembrete="' + res.id + '">' + core.escaparHtml(lembrete) + "</span></article>";
    }).join("");
    document.querySelectorAll("[data-cancelar]").forEach(function (b) {
      b.addEventListener("click", function () {
        salvarReservas(lerReservas().filter(function (x) { return x.id !== b.getAttribute("data-cancelar"); }));
        desenharTudo();
      });
    });
    document.querySelectorAll("[data-lembrete]").forEach(function (b) {
      b.addEventListener("click", function () {
        var texto = document.querySelector('[data-texto-lembrete="' + b.getAttribute("data-lembrete") + '"]').textContent;
        if (navigator.clipboard) navigator.clipboard.writeText(texto);
        b.textContent = "Lembrete copiado ✓";
      });
    });
  }

  function desenharTudo() { desenharOpcoes(); desenharSemana(); desenharResumo(); desenharPainel(); }

  document.querySelectorAll("[data-nicho]").forEach(function (b) {
    b.addEventListener("click", function () {
      estado.nicho = b.getAttribute("data-nicho");
      estado.servicoId = null; estado.profissionalId = null; estado.data = null; estado.horario = null;
      document.querySelectorAll("[data-nicho]").forEach(function (x) {
        x.setAttribute("aria-selected", String(x === b));
      });
      desenharTudo();
    });
  });
  $("semana-anterior").addEventListener("click", function () { estado.semanaOffset--; desenharSemana(); });
  $("semana-proxima").addEventListener("click", function () { estado.semanaOffset++; desenharSemana(); });

  $("form-agenda").addEventListener("submit", function (evento) {
    evento.preventDefault();
    var erro = $("form-erro");
    function falhar(msg) { erro.textContent = msg; erro.hidden = false; erro.scrollIntoView({ behavior: "smooth", block: "center" }); }
    erro.hidden = true;

    var s = servico(), p = profissional();
    if (!s || !p || !estado.data || !estado.horario) return falhar("Escolha serviço, profissional, dia e horário livre.");
    var nome = $("cliente-nome").value.trim();
    var obs = $("cliente-obs").value.trim();
    if (nome.length < 2) return falhar("Informe seu nome.");
    if (core.pareceCartao(nome) || core.pareceCartao(obs)) {
      return falhar("Não informe número de cartão aqui. O sinal é pago por Pix ou na página segura da operadora.");
    }
    var fone = core.validarWhatsApp($("cliente-whatsapp").value);
    if (!fone.ok) return falhar(fone.erro);

    var cfg = lerConfig();
    var sinal = core.calcularSinal(s.precoCentavos, cfg);
    var reserva = {
      id: "res-" + Date.now().toString(36),
      nicho: estado.nicho, cliente: nome, whatsapp: fone.digitos, obs: obs,
      servico: s.nome, profissional: p.nome, profissionalId: p.id,
      data: estado.data, horario: estado.horario, duracaoMin: s.duracaoMin,
      precoCentavos: s.precoCentavos, sinalCentavos: sinal,
      status: sinal > 0 ? "aguardando-sinal" : "confirmado",
      expiraEm: new Date(Date.now() + cfg.expiraReservaMinutos * 60000).toISOString(),
      lembretes: core.agendaLembretes({ data: estado.data, horario: estado.horario }, cfg)
    };
    var reservas = lerReservas();
    if (core.haConflito(reservas, reserva)) return falhar("Esse horário acabou de ser reservado. Escolha outro, por favor.");
    reservas.push(reserva);
    salvarReservas(reservas);

    var confirmacao = $("confirmacao");
    confirmacao.hidden = false;
    confirmacao.innerHTML = "<h3>Horário segurado para você, " + core.escaparHtml(nome) + " ✓</h3>" +
      "<p>" + core.escaparHtml(core.mensagemConfirmacao(reserva, NEGOCIO, cfg)) + "</p>" +
      (sinal > 0
        ? "<p><strong>Para confirmar de verdade</strong>, pague o sinal de " + core.formatarReais(sinal) +
          " em até " + cfg.expiraReservaMinutos + " minutos:</p>" +
          "<p>Pix (demonstração): <code>pix@studiovitta.exemplo</code> — num negócio real, aqui entra a chave Pix dele ou o botão para o link seguro da operadora. Nenhum dado de cartão é pedido nesta página.</p>" +
          '<button type="button" class="botao botao-principal" id="simular-sinal">Simular sinal pago</button>'
        : "<p>Serviço gratuito: nenhum sinal é pedido.</p>") +
      "<p>Lembrete que o cliente recebe:</p><textarea readonly>" +
      core.escaparHtml(core.mensagemLembrete(reserva, NEGOCIO)) + "</textarea>";
    confirmacao.scrollIntoView({ behavior: "smooth" });

    var botaoSimular = $("simular-sinal");
    if (botaoSimular) botaoSimular.addEventListener("click", function () {
      var atuais = lerReservas().map(function (x) {
        if (x.id === reserva.id) { x.status = "confirmado"; x.sinalPagoEm = new Date().toISOString(); }
        return x;
      });
      salvarReservas(atuais);
      botaoSimular.textContent = "Sinal confirmado ✓ Horário garantido";
      botaoSimular.disabled = true;
      desenharTudo();
    });
    desenharTudo();
  });

  var cfgAtual = lerConfig();
  $("cfg-percentual").value = cfgAtual.sinalPercentual;
  $("cfg-remarcar").value = cfgAtual.remarcarAteHorasAntes;
  $("form-config").addEventListener("submit", function (evento) {
    evento.preventDefault();
    var cfg = core.normalizarConfig(Object.assign({}, lerConfig(), {
      sinalPercentual: Number($("cfg-percentual").value),
      remarcarAteHorasAntes: Number($("cfg-remarcar").value)
    }));
    localStorage.setItem(CHAVE_CONFIG, JSON.stringify(cfg));
    desenharTudo();
  });

  $("exportar-csv").addEventListener("click", function () {
    var linhas = [["cliente", "whatsapp", "servico", "profissional", "data", "horario", "preco", "sinal", "status"]];
    lerReservas().forEach(function (r) {
      linhas.push([r.cliente, r.whatsapp, r.servico, r.profissional, r.data, r.horario,
        (r.precoCentavos / 100).toFixed(2), (r.sinalCentavos / 100).toFixed(2), r.status]);
    });
    var csv = linhas.map(function (l) {
      return l.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(";");
    }).join("\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = "reservas-agenda-anti-falta.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  });
  $("limpar-demo").addEventListener("click", function () {
    localStorage.removeItem(CHAVE_RESERVAS);
    $("confirmacao").hidden = true;
    desenharTudo();
  });

  desenharTudo();

  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* página segue normal sem cache */ });
  }
})();
