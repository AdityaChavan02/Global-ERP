/**
 * Serve /assets/* directly and turn a missing file into a real 404.
 *
 * Cloudflare Pages ignores a `404` status in `_redirects`, and its SPA
 * fallback (`/* /index.html 200`) otherwise answers a request for a chunk
 * that a newer deploy removed with index.html at HTTP 200. The browser then
 * tries to run HTML as an ES module and throws "Failed to fetch dynamically
 * imported module" - a success response the client cannot distinguish from
 * a real failure.
 *
 * A Function on /assets/* runs before `_redirects`. `context.next()` serves
 * the real file when it exists (correct mime, immutable caching). When it
 * does not, `next()` falls through to the SPA fallback and hands back HTML;
 * we detect that by content-type and return a genuine 404 instead, which is
 * what lets Vite's preload helper reject and lib/chunkReload reload the tab.
 */
export const onRequest: PagesFunction = async (context) => {
  const response = await context.next();
  const contentType = response.headers.get("content-type") ?? "";

  // An asset request that comes back as an HTML document means the file is
  // gone - a stale chunk after a deploy, not a real asset.
  if (contentType.includes("text/html")) {
    return new Response("Not Found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  return response;
};
