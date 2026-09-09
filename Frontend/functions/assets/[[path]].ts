/**
 * Serve /assets/* directly and let a missing file 404 for real.
 *
 * Cloudflare Pages ignores a `404` status in `_redirects`, so without this
 * the SPA catch-all (`/* /index.html 200`) answers a request for a chunk
 * that a newer deploy removed with index.html at HTTP 200. The browser then
 * tries to run HTML as an ES module and throws "Failed to fetch dynamically
 * imported module" - a success response the client cannot distinguish from
 * a real failure.
 *
 * Because a Function claims the /assets/* path, `_redirects` never runs for
 * it. `context.next()` serves the real file when it exists (correct
 * application/javascript, immutable caching from _headers) and returns a
 * genuine 404 when it does not - which is what lets lib/chunkReload detect a
 * stale deploy and reload the tab.
 */
export const onRequest: PagesFunction = async (context) => {
  return context.next();
};
