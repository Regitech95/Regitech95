/* Agenda Anti-Falta — interface demonstrativa.
 * Reaproveita o desenho das demos de barbearia, salão e estética:
 * agenda da semana por profissional, pagar agora (sinal) ou no dia,
 * lista de espera com encaixe ao cancelar, aniversariantes do mês/semana,
 * área do dono protegida e pagamento sem guardar cartão.
 * Nesta demonstração as reservas ficam só neste navegador. Num negócio
 * real, agenda, lembretes e confirmação de pagamento rodam no servidor. */
(function () {
  "use strict";
  var core = window.AgendaCore;
  var NEGOCIO = "Studio Vitta";
  var CHAVE_RESERVAS = "agenda-anti-falta:reservas";
  var CHAVE_ESPERA = "agenda-anti-falta:lista-espera";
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

  var estado = { nicho: "barbearia", servicoId: null, profissionalId: null, data: null, horario: null, semanaOffset: 0, periodoAniversario: "mes" };
  var aniversariantesAtuais = [];

  function $(id) { return document.getElementById(id); }
  function lerReservas() {
    try { var r = JSON.parse(localStorage.getItem(CHAVE_RESERVAS) || "[]"); return Array.isArray(r) ? r : []; }
    catch (e) { return []; }
  }
  function salvarReservas(r) { localStorage.setItem(CHAVE_RESERVAS, JSON.stringify(r)); }
  function lerEspera() {
    try { var r = JSON.parse(localStorage.getItem(CHAVE_ESPERA) || "[]"); return Array.isArray(r) ? r : []; }
    catch (e) { return []; }
  }
  function salvarEspera(r) { localStorage.setItem(CHAVE_ESPERA, JSON.stringify(r)); }
  function copiarTexto(texto, botao, rotulo) {
    if (navigator.clipboard) navigator.clipboard.writeText(texto);
    if (botao) botao.textContent = rotulo || "Copiado ✓";
  }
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

  /* Opções do formulário da lista de espera seguem o nicho escolhido e
   * preservam o que o cliente já selecionou ao redesenhar a página. */
  function desenharOpcoesEspera() {
    var servicoSel = $("espera-servico"), profSel = $("espera-profissional"), horaSel = $("espera-horario");
    var servicoAtual = servicoSel.value || estado.servicoId;
    var profAtual = profSel.value || estado.profissionalId;
    var horaAtual = horaSel.value;
    servicoSel.innerHTML = nicho().servicos.map(function (s) {
      return '<option value="' + s.id + '">' + core.escaparHtml(s.nome) + " · " +
        (s.precoCentavos ? core.formatarReais(s.precoCentavos) : "Grátis") + "</option>";
    }).join("");
    profSel.innerHTML = nicho().profissionais.map(function (p) {
      return '<option value="' + p.id + '">' + core.escaparHtml(p.nome) + "</option>";
    }).join("");
    var horarios = [];
    for (var h = 9; h < 19; h++) { horarios.push(pad(h) + ":00"); horarios.push(pad(h) + ":30"); }
    horaSel.innerHTML = horarios.map(function (hora) {
      return '<option value="' + hora + '">' + hora + "</option>";
    }).join("");
    servicoSel.value = nicho().servicos.some(function (s) { return s.id === servicoAtual; })
      ? servicoAtual : nicho().servicos[0].id;
    profSel.value = nicho().profissionais.some(function (p) { return p.id === profAtual; })
      ? profAtual : nicho().profissionais[0].id;
    if (horaAtual) horaSel.value = horaAtual;
    var dataInput = $("espera-data");
    dataInput.min = iso(new Date());
    if (!dataInput.value) dataInput.value = estado.data || iso(new Date());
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

  function mostrarAvisoEncaixe(titulo, texto, mensagem) {
    var aviso = $("aviso-encaixe");
    aviso.hidden = false;
    aviso.innerHTML = "<h4>" + core.escaparHtml(titulo) + "</h4><p>" + core.escaparHtml(texto) + "</p>" +
      (mensagem
        ? '<textarea class="mensagem-pronta" readonly id="aviso-encaixe-texto">' +
          core.escaparHtml(mensagem) + "</textarea>" +
          '<button type="button" class="botao botao-principal" id="aviso-encaixe-copiar">Copiar mensagem</button>'
        : "");
    var botao = $("aviso-encaixe-copiar");
    if (botao) botao.addEventListener("click", function () {
      copiarTexto($("aviso-encaixe-texto").value, botao, "Mensagem copiada ✓");
    });
    aviso.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  /* Cancelar não apaga a reserva: marca "cancelado", libera o horário e
   * oferece a vaga ao primeiro compatível da lista de espera. */
  function cancelarReserva(id) {
    var vaga = null;
    var reservas = lerReservas().map(function (res) {
      if (res.id === id && res.status !== "cancelado") {
        res = Object.assign({}, res, { status: "cancelado", canceladoEm: new Date().toISOString() });
        vaga = res;
      }
      return res;
    });
    if (!vaga) return;
    salvarReservas(reservas);
    var resultado = core.promoverListaEspera(lerEspera(), vaga, { negocio: NEGOCIO, config: lerConfig() });
    salvarEspera(resultado.lista);
    desenharTudo();
    if (resultado.promovido) {
      mostrarAvisoEncaixe("Vaga oferecida para " + resultado.promovido.cliente,
        "Reserva cancelada e encaixe oferecido ao primeiro compatível da lista de espera. " +
        "Copie a mensagem e envie no WhatsApp; quando a pessoa aceitar, confirme o encaixe na lista abaixo.",
        resultado.mensagem);
    } else {
      mostrarAvisoEncaixe("Reserva cancelada",
        "Ninguém na lista de espera combina com esse profissional, data e horário. O horário voltou a ficar livre.", null);
    }
  }

  function confirmarEncaixe(id) {
    var entrada = lerEspera().find(function (x) { return x.id === id; });
    if (!entrada || entrada.status !== "encaixe-oferecido") return;
    var cfg = lerConfig();
    var sinal = core.calcularSinal(entrada.precoCentavos, cfg);
    var reserva = {
      id: "res-" + Date.now().toString(36),
      nicho: entrada.nicho, cliente: entrada.cliente, whatsapp: entrada.whatsapp,
      aniversario: entrada.aniversario || null, obs: "Encaixe da lista de espera",
      servico: entrada.servico, profissional: entrada.profissional, profissionalId: entrada.profissionalId,
      data: entrada.encaixeData || entrada.data, horario: entrada.encaixeHorario || entrada.horario,
      duracaoMin: entrada.duracaoMin, precoCentavos: entrada.precoCentavos, sinalCentavos: sinal,
      status: sinal > 0 ? "aguardando-sinal" : "confirmado",
      expiraEm: new Date(Date.now() + cfg.expiraReservaMinutos * 60000).toISOString(),
      lembretes: core.agendaLembretes({ data: entrada.encaixeData || entrada.data, horario: entrada.encaixeHorario || entrada.horario }, cfg)
    };
    var reservas = lerReservas();
    if (core.haConflito(reservas, reserva)) {
      mostrarAvisoEncaixe("Esse horário já foi preenchido",
        "Outra reserva ocupou a vaga antes da confirmação. O encaixe continua oferecido na lista; recuse para chamar o próximo ou combine outro horário com o cliente.", null);
      return;
    }
    reservas.push(reserva);
    salvarReservas(reservas);
    salvarEspera(lerEspera().map(function (x) {
      return x.id === id ? Object.assign({}, x, { status: "encaixado", encaixadoEm: new Date().toISOString() }) : x;
    }));
    desenharTudo();
    mostrarAvisoEncaixe("Encaixe confirmado para " + entrada.cliente,
      sinal > 0
        ? "Reserva criada aguardando o sinal de " + core.formatarReais(sinal) + " (Pix ou link seguro da operadora, abatido no atendimento)."
        : "Reserva criada e confirmada (serviço gratuito, sem sinal).",
      core.mensagemConfirmacao(reserva, NEGOCIO, cfg));
  }

  /* Não aceitou: sai da fila e a mesma vaga vai para o próximo compatível. */
  function recusarEncaixe(id) {
    var entrada = lerEspera().find(function (x) { return x.id === id; });
    if (!entrada) return;
    var lista = lerEspera().map(function (x) {
      return x.id === id ? Object.assign({}, x, { status: "recusado" }) : x;
    });
    var vaga = {
      id: entrada.encaixeReservaCanceladaId, profissionalId: entrada.profissionalId,
      data: entrada.encaixeData || entrada.data, horario: entrada.encaixeHorario || entrada.horario,
      duracaoMin: entrada.encaixeDuracaoMin || entrada.duracaoMin
    };
    var resultado = core.promoverListaEspera(lista, vaga, { negocio: NEGOCIO, config: lerConfig() });
    salvarEspera(resultado.lista);
    desenharTudo();
    if (resultado.promovido) {
      mostrarAvisoEncaixe("Vaga oferecida para " + resultado.promovido.cliente,
        "O próximo compatível da lista de espera foi chamado. Copie a mensagem e envie no WhatsApp.",
        resultado.mensagem);
    } else {
      mostrarAvisoEncaixe("Encaixe recusado",
        "Ninguém mais na lista combina com essa vaga. O horário continua livre na agenda.", null);
    }
  }

  function desenharEsperaPainel() {
    var lista = lerEspera();
    var cfg = lerConfig();
    if (!lista.length) {
      $("lista-espera-painel").innerHTML = "<p>Ninguém na lista de espera ainda. Quando um horário lotar, o cliente entra pelo formulário acima e aparece aqui.</p>";
      return;
    }
    var aguardando = lista.filter(function (x) { return !x.status || x.status === "aguardando"; });
    var rotulos = { aguardando: "aguardando vaga", "encaixe-oferecido": "encaixe oferecido", encaixado: "encaixado ✓", recusado: "não aceitou" };
    $("lista-espera-painel").innerHTML = lista.map(function (item) {
      var status = item.status || "aguardando";
      var aniversario = core.validarAniversario(item.aniversario);
      var html = '<article class="reserva"><strong>' + core.escaparHtml(item.cliente) + "</strong> · " +
        core.escaparHtml(item.servico) + " com " + core.escaparHtml(item.profissional) +
        " · quer " + item.data.split("-").reverse().join("/") + " às " + item.horario +
        ' · <span class="status ' + status + '">' + (rotulos[status] || status) + "</span>" +
        (status === "aguardando" ? " · posição " + (aguardando.indexOf(item) + 1) + " da fila" : "") +
        "<br>WhatsApp " + core.escaparHtml(item.whatsapp || "") +
        (aniversario.ok && !aniversario.vazio ? " · 🎂 " + aniversario.texto : "");
      if (status === "encaixe-oferecido") {
        var vaga = { data: item.encaixeData || item.data, horario: item.encaixeHorario || item.horario };
        html += "<br>Encaixe oferecido: " + vaga.data.split("-").reverse().join("/") + " às " + vaga.horario +
          '<textarea class="mensagem-pronta" readonly data-texto-encaixe="' + item.id + '">' +
          core.escaparHtml(core.mensagemEncaixe(item, vaga, NEGOCIO, cfg)) + "</textarea>" +
          '<button type="button" class="botao" data-copiar-encaixe="' + item.id + '">Copiar mensagem de encaixe</button>' +
          '<button type="button" class="botao botao-principal" data-confirmar-encaixe="' + item.id + '">Cliente aceitou — confirmar encaixe</button>' +
          '<button type="button" class="botao" data-recusar-encaixe="' + item.id + '">Não aceitou — chamar o próximo</button>';
      } else if (status === "aguardando") {
        html += '<br><button type="button" class="botao" data-remover-espera="' + item.id + '">Remover da lista</button>';
      }
      return html + "</article>";
    }).join("");
    document.querySelectorAll("[data-copiar-encaixe]").forEach(function (b) {
      b.addEventListener("click", function () {
        var texto = document.querySelector('[data-texto-encaixe="' + b.getAttribute("data-copiar-encaixe") + '"]').value;
        copiarTexto(texto, b, "Mensagem copiada ✓");
      });
    });
    document.querySelectorAll("[data-confirmar-encaixe]").forEach(function (b) {
      b.addEventListener("click", function () { confirmarEncaixe(b.getAttribute("data-confirmar-encaixe")); });
    });
    document.querySelectorAll("[data-recusar-encaixe]").forEach(function (b) {
      b.addEventListener("click", function () { recusarEncaixe(b.getAttribute("data-recusar-encaixe")); });
    });
    document.querySelectorAll("[data-remover-espera]").forEach(function (b) {
      b.addEventListener("click", function () {
        salvarEspera(lerEspera().filter(function (x) { return x.id !== b.getAttribute("data-remover-espera"); }));
        desenharTudo();
      });
    });
  }

  function desenharAniversariantes() {
    var cfg = lerConfig();
    aniversariantesAtuais = core.aniversariantes(
      lerReservas().concat(lerEspera()), new Date(), estado.periodoAniversario);
    if (!aniversariantesAtuais.length) {
      $("lista-aniversariantes").innerHTML = "<p>Nenhum aniversariante " +
        (estado.periodoAniversario === "semana" ? "nos próximos 7 dias" : "neste mês") +
        " entre os clientes que informaram dia/mês de aniversário.</p>";
      return;
    }
    $("lista-aniversariantes").innerHTML = aniversariantesAtuais.map(function (cliente, indice) {
      return '<article class="reserva">🎂 <strong>' + core.escaparHtml(cliente.cliente) + "</strong> · " +
        cliente.aniversarioTexto +
        (cliente.whatsapp ? " · WhatsApp " + core.escaparHtml(cliente.whatsapp) : "") +
        '<br><button type="button" class="botao" data-copiar-aniversario="' + indice + '">Copiar parabéns</button></article>';
    }).join("");
    document.querySelectorAll("[data-copiar-aniversario]").forEach(function (b) {
      b.addEventListener("click", function () {
        var cliente = aniversariantesAtuais[Number(b.getAttribute("data-copiar-aniversario"))];
        copiarTexto(core.mensagemAniversario(cliente, NEGOCIO, cfg), b, "Parabéns copiado ✓");
      });
    });
  }

  function desenharPainel() {
    var reservas = lerReservas();
    var hoje = iso(new Date());
    var r = core.resumoDoDia(reservas, hoje);
    var espera = core.resumoListaEspera(lerEspera());
    var aniversariantesMes = core.aniversariantes(reservas.concat(lerEspera()), new Date(), "mes").length;
    $("cartoes-resumo").innerHTML =
      '<div class="cartao"><b>' + r.confirmados + "</b><span>confirmados hoje</span></div>" +
      '<div class="cartao"><b>' + r.aguardandoSinal + "</b><span>aguardando sinal</span></div>" +
      '<div class="cartao"><b>' + core.formatarReais(r.sinalRecebidoCentavos) + "</b><span>sinal já garantido hoje</span></div>" +
      '<div class="cartao"><b>' + core.formatarReais(r.aReceberCentavos) + "</b><span>a receber no atendimento</span></div>" +
      '<div class="cartao"><b>' + espera.aguardando + "</b><span>na lista de espera" +
        (espera.encaixeOferecido ? " (+" + espera.encaixeOferecido + " encaixe oferecido)" : "") + "</span></div>" +
      '<div class="cartao"><b>' + aniversariantesMes + "</b><span>aniversariantes do mês</span></div>";

    if (!reservas.length) {
      $("lista-reservas").innerHTML = "<p>Nenhuma reserva de teste ainda. Faça um agendamento acima e ele aparece aqui.</p>";
    } else {
      $("lista-reservas").innerHTML = reservas.slice().reverse().map(function (res) {
        var aniversario = core.validarAniversario(res.aniversario);
        var rotulo = res.status === "confirmado" ? "sinal pago (demo)"
          : res.status === "aguardando-sinal" ? "aguardando sinal"
          : res.status === "cancelado" ? "cancelado" : res.status;
        return '<article class="reserva"><strong>' + core.escaparHtml(res.cliente) + "</strong> · " +
          core.escaparHtml(res.servico) + " com " + core.escaparHtml(res.profissional) + " · " +
          res.data.split("-").reverse().join("/") + " às " + res.horario +
          ' · <span class="status ' + res.status + '">' + rotulo + "</span>" +
          (aniversario.ok && !aniversario.vazio ? " · 🎂 " + aniversario.texto : "") +
          "<br>Sinal " + core.formatarReais(res.sinalCentavos) + " de " + core.formatarReais(res.precoCentavos) +
          (res.status === "cancelado" ? "</article>"
            : '<br><button type="button" class="botao" data-lembrete="' + res.id + '">Copiar lembrete</button>' +
              '<button type="button" class="botao" data-cancelar="' + res.id + '">Cancelar reserva</button>' +
              '<span hidden data-texto-lembrete="' + res.id + '">' +
              core.escaparHtml(core.mensagemLembrete(res, NEGOCIO)) + "</span></article>");
      }).join("");
      document.querySelectorAll("[data-cancelar]").forEach(function (b) {
        b.addEventListener("click", function () { cancelarReserva(b.getAttribute("data-cancelar")); });
      });
      document.querySelectorAll("[data-lembrete]").forEach(function (b) {
        b.addEventListener("click", function () {
          var texto = document.querySelector('[data-texto-lembrete="' + b.getAttribute("data-lembrete") + '"]').textContent;
          copiarTexto(texto, b, "Lembrete copiado ✓");
        });
      });
    }
    desenharEsperaPainel();
    desenharAniversariantes();
  }

  function desenharTudo() { desenharOpcoes(); desenharOpcoesEspera(); desenharSemana(); desenharResumo(); desenharPainel(); }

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
    var aniversario = core.validarAniversario($("cliente-aniversario").value);
    if (!aniversario.ok) return falhar(aniversario.erro);

    var cfg = lerConfig();
    var sinal = core.calcularSinal(s.precoCentavos, cfg);
    var reserva = {
      id: "res-" + Date.now().toString(36),
      nicho: estado.nicho, cliente: nome, whatsapp: fone.digitos, obs: obs,
      aniversario: aniversario.aniversario,
      servico: s.nome, profissional: p.nome, profissionalId: p.id,
      data: estado.data, horario: estado.horario, duracaoMin: s.duracaoMin,
      precoCentavos: s.precoCentavos, sinalCentavos: sinal,
      status: sinal > 0 ? "aguardando-sinal" : "confirmado",
      expiraEm: new Date(Date.now() + cfg.expiraReservaMinutos * 60000).toISOString(),
      lembretes: core.agendaLembretes({ data: estado.data, horario: estado.horario }, cfg)
    };
    var reservas = lerReservas();
    if (core.haConflito(reservas, reserva)) {
      /* Horário lotou: deixa a lista de espera já preenchida para o cliente. */
      $("espera-servico").value = s.id;
      $("espera-profissional").value = p.id;
      $("espera-data").value = estado.data;
      $("espera-horario").value = estado.horario;
      $("espera-nome").value = nome;
      $("espera-whatsapp").value = $("cliente-whatsapp").value;
      $("espera-aniversario").value = $("cliente-aniversario").value;
      return falhar("Esse horário acabou de ser reservado. Escolha outro — ou entre na lista de espera logo abaixo, já deixamos seus dados preenchidos.");
    }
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

  $("form-espera").addEventListener("submit", function (evento) {
    evento.preventDefault();
    var erro = $("espera-erro");
    function falhar(msg) { erro.textContent = msg; erro.hidden = false; erro.scrollIntoView({ behavior: "smooth", block: "center" }); }
    erro.hidden = true;

    var s = nicho().servicos.find(function (x) { return x.id === $("espera-servico").value; });
    var p = nicho().profissionais.find(function (x) { return x.id === $("espera-profissional").value; });
    if (!s || !p) return falhar("Escolha serviço e profissional.");
    var dataDesejada = $("espera-data").value;
    var horarioDesejado = $("espera-horario").value;
    if (dataDesejada && new Date(dataDesejada + "T" + horarioDesejado + ":00") <= new Date()) {
      return falhar("Esse dia/horário já passou. Escolha um horário futuro para a lista de espera.");
    }
    var validacao = core.validarEntradaListaEspera({
      id: "esp-" + Date.now().toString(36),
      nicho: estado.nicho,
      cliente: $("espera-nome").value,
      whatsapp: $("espera-whatsapp").value,
      aniversario: $("espera-aniversario").value,
      servico: s.nome, servicoId: s.id,
      profissional: p.nome, profissionalId: p.id,
      data: dataDesejada, horario: horarioDesejado,
      duracaoMin: s.duracaoMin, precoCentavos: s.precoCentavos,
      criadoEm: new Date().toISOString()
    });
    if (!validacao.ok) return falhar(validacao.erro);
    var lista = lerEspera();
    if (core.jaNaListaEspera(lista, validacao.entrada)) {
      return falhar("Você já está na lista de espera para esse profissional, dia e horário.");
    }
    lista.push(validacao.entrada);
    salvarEspera(lista);
    var confirmacao = $("espera-confirmacao");
    confirmacao.hidden = false;
    confirmacao.innerHTML = "<h3>Você entrou na lista de espera, " +
      core.escaparHtml(validacao.entrada.cliente) + " ✓</h3><p>" +
      core.escaparHtml(core.mensagemListaEspera(validacao.entrada, NEGOCIO)) + "</p>" +
      "<p>Se alguém cancelar um horário compatível, a vaga é oferecida a quem entrou primeiro na fila.</p>";
    confirmacao.scrollIntoView({ behavior: "smooth" });
    desenharTudo();
  });

  document.querySelectorAll("[data-aniversario-periodo]").forEach(function (b) {
    b.addEventListener("click", function () {
      estado.periodoAniversario = b.getAttribute("data-aniversario-periodo");
      document.querySelectorAll("[data-aniversario-periodo]").forEach(function (x) {
        x.setAttribute("aria-pressed", String(x === b));
      });
      desenharAniversariantes();
    });
  });

  var cfgAtual = lerConfig();
  $("cfg-percentual").value = cfgAtual.sinalPercentual;
  $("cfg-remarcar").value = cfgAtual.remarcarAteHorasAntes;
  $("cfg-janela-espera").value = cfgAtual.listaEsperaJanelaMinutos;
  $("cfg-aniversario-beneficio").value = cfgAtual.aniversarioBeneficio;
  $("form-config").addEventListener("submit", function (evento) {
    evento.preventDefault();
    if (core.pareceCartao($("cfg-aniversario-beneficio").value)) {
      $("cfg-aniversario-beneficio").value = "";
      return;
    }
    var cfg = core.normalizarConfig(Object.assign({}, lerConfig(), {
      sinalPercentual: Number($("cfg-percentual").value),
      remarcarAteHorasAntes: Number($("cfg-remarcar").value),
      listaEsperaJanelaMinutos: Number($("cfg-janela-espera").value),
      aniversarioBeneficio: $("cfg-aniversario-beneficio").value
    }));
    localStorage.setItem(CHAVE_CONFIG, JSON.stringify(cfg));
    desenharTudo();
  });

  $("exportar-csv").addEventListener("click", function () {
    var linhas = [["cliente", "whatsapp", "aniversario", "servico", "profissional", "data", "horario", "preco", "sinal", "status"]];
    lerReservas().forEach(function (r) {
      var aniversario = core.validarAniversario(r.aniversario);
      linhas.push([r.cliente, r.whatsapp,
        aniversario.ok && !aniversario.vazio ? aniversario.texto : "",
        r.servico, r.profissional, r.data, r.horario,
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
    localStorage.removeItem(CHAVE_ESPERA);
    $("confirmacao").hidden = true;
    $("espera-confirmacao").hidden = true;
    $("aviso-encaixe").hidden = true;
    desenharTudo();
  });

  desenharTudo();

  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* página segue normal sem cache */ });
  }
})();
