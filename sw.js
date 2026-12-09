// Guarda la web en el móvil para que abra aunque no haya cobertura o vaya muy lenta.
// La página se pide siempre primero a internet (así se ve la última versión en cuanto Javi la publica);
// si no hay red o tarda más de 3 segundos, se abre la copia guardada. Los datos (ofertas, compras) no pasan por aquí:
// los pide la página a Supabase, y si no hay red enseña lo último que guardó.
const CACHE = "chollos-v1";
const PROPIOS = ["./", "index.html", "config.js", "manifest.webmanifest", "icono-180.png", "icono-192.png", "icono-512.png"];
// la librería de Supabase lleva la versión en la dirección: nunca cambia, así que se puede guardar para siempre
const LIBRERIA = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PROPIOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.href === LIBRERIA) e.respondWith(primeroGuardada(req));
  else if (url.origin === location.origin) e.respondWith(primeroRed(req));
  // todo lo demás (Supabase, fotos de Vinted, tipos de letra) va directo, como siempre
});

async function primeroGuardada(req) {
  const c = await caches.open(CACHE);
  const g = await c.match(req);
  if (g) return g;
  const r = await fetch(req);
  if (r.ok) c.put(req, r.clone());
  return r;
}

async function primeroRed(req) {
  const c = await caches.open(CACHE);
  const red = fetch(req).then((r) => {
    if (r.ok) c.put(req, r.clone());
    return r;
  });
  red.catch(() => {});  // si falla, ya se encarga el try de abajo
  const guardada = () => c.match(req, {ignoreSearch: true})
    .then((g) => g || (req.mode === "navigate" ? c.match("./") : undefined));
  // si la red falla, la copia guardada; si tarda más de 3 s y hay copia, la copia (la red sigue y la actualiza para la próxima)
  const espera = new Promise((ok) => setTimeout(ok, 3000)).then(guardada);
  try {
    return await Promise.race([red, espera.then((g) => g || red)]);
  } catch {
    return (await guardada()) || Response.error();
  }
}
