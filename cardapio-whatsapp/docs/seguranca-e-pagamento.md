# Segurança e pagamento — Cardápio WhatsApp

## Pagamento: nunca dado de cartão nesta página

- A página **não tem campo de cartão** e nunca pede número, validade ou CVV —
  nem no checkout, nem nas observações, nem no painel.
- **Pix do negócio**: a chave exibida é a do próprio restaurante; o cliente
  confere nome do recebedor e valor no banco dele e manda o comprovante na
  conversa. Trocar a chave exige alterar a configuração publicada — por isso
  o acesso à publicação/hospedagem do cliente real deve ter senha forte e
  verificação em duas etapas.
- **Cartão só pelo link seguro da operadora de pagamento** (ex.: PagBank,
  InfinitePay ou outra contratada pelo negócio): os dados do cartão são
  informados apenas na página da operadora, o dinheiro cai na conta
  cadastrada nela e desviar o destino exige entrar nessa conta. Taxas,
  parcelas e prazo de recebimento seguem o contrato do negócio com a
  operadora — a página não promete taxa zero de operadora, apenas elimina a
  comissão de plataforma de delivery.
- **Recusa de texto que parece cartão**: nome, endereço e observações passam
  por detecção de sequência de 13–19 dígitos (com ou sem espaços/traços,
  com conferência de Luhn nas mais curtas). Se parecer cartão, o pedido não
  é montado e o cliente é orientado a pagar por Pix ou pelo link da
  operadora. Isso evita que dado de cartão viaje na mensagem do WhatsApp.
- A mensagem do pedido leva só o necessário para a cozinha e a entrega:
  nome, WhatsApp, itens, endereço (na entrega) e forma de pagamento escolhida.

## Área do dono

Reaproveita o padrão demonstrativo da casa (`seguranca.js`/`seguranca.css`),
com `data-negocio="cardapio-whatsapp-sabor-brasa"` próprio, para não misturar
credenciais entre projetos:

- Senha forte obrigatória (12+ caracteres, maiúscula, minúscula, número,
  símbolo; sem senha comum, sequência óbvia ou nome do negócio), guardada
  como **hash PBKDF2 com sal** — nunca em texto puro.
- Bloqueio temporário após 5 tentativas erradas.
- **Verificação em duas etapas** por aplicativo autenticador (TOTP) com
  códigos de recuperação de uso único; o segredo fica cifrado com a senha
  (AES-GCM) neste aparelho.
- Sessão que expira após 15 minutos sem uso (máximo de 8 horas),
  **registro de acessos** e **desconectar de todos os aparelhos**.
- O painel (pedidos de teste, ticket médio, cupons, ajustes) só aparece
  depois do login; antes disso, um aviso de área protegida ocupa o lugar.
- Cupons usados são exibidos com o WhatsApp mascarado (só os 4 últimos
  dígitos) para reduzir exposição desnecessária.

## Limites da demonstração e caminho de produção

Nesta demo não há servidor: credencial, pedidos de teste, cupons e ajustes
vivem no navegador de quem testa. Isso é suficiente para demonstrar o fluxo,
mas **não** é o desenho de produção:

- Login, sessões, registro de acessos e duas etapas devem rodar no
  **servidor**, valendo para todos os aparelhos do dono e da equipe.
- O cupom "uma vez por WhatsApp" precisa de controle no servidor para valer
  entre aparelhos; localmente ele é apenas demonstrativo.
- Pedidos reais devem ser gravados no servidor (histórico, ticket, cupons),
  com acesso restrito e cópia de segurança.
- Confirmação automática de pagamento depende da integração com a operadora
  contratada; sem ela, a confirmação é manual na conversa.
- Cabeçalhos em `_headers` (CSP `default-src 'self'`, anti-frame,
  `nosniff`, política de permissões fechada) devem ser mantidos na
  hospedagem real; qualquer script externo novo exige revisão da CSP.

Nenhuma página é "100% segura": o desenho é em camadas — não guardar cartão,
operadora cuidando do pagamento, senha forte + duas etapas no dono, sessão
curta, registro de acessos e CSP restritiva — com correção rápida se algo
mudar.
