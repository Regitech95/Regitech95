/* Cache do essencial para internet fraca. Troque a versão ao publicar mudanças. */
var CACHE = "fidelidade-google-v1";
var ARQUIVOS = ["./", "index.html", "estilo.css", "seguranca.css", "fidelidade-core.js", "script.js", "seguranca.js"];

self.addEventListener("install", function (evento) {
  evento.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ARQUIVOS); }));
  self.skipWaiting();
});
self.addEventListener("activate", function (evento) {
  evento.waitUntil(caches.keys().then(function (chaves) {
    return Promise.all(chaves.filter(function (c) { return c !== CACHE; })
      .map(function (c) { return caches.delete(c); }));
  }));
  self.clients.claim();
});
self.addEventListener("fetch", function (evento) {
  if (evento.request.method !== "GET") return;
  evento.respondWith(
    fetch(evento.request).then(function (resposta) {
      var copia = resposta.clone();
      caches.open(CACHE).then(function (c) { c.put(evento.request, copia); });
      return resposta;
    }).catch(function () { return caches.match(evento.request); })
  );
});
