// Relay for eSSL/ZKTeco terminals: the terminal speaks plain HTTP on port 80 and cannot follow
// redirects, so it cannot reach Google directly. This Worker takes its /iclock/* requests and
// forwards them to ClusterHR over HTTPS, adding the shared key so the terminal does not need one.
const TARGET = "https://hr.enggclusterpune.com";

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/iclock/")) return new Response("Not found", { status: 404 });
    const headers = new Headers(req.headers);
    headers.set("X-ADMS-Key", env.ESSL_ADMS_KEY);
    headers.delete("host");
    return fetch(TARGET + url.pathname + url.search, {
      method: req.method,
      headers,
      body: ["GET", "HEAD"].includes(req.method) ? undefined : req.body,
      redirect: "manual",
    });
  },
};
