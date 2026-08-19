const BACKEND_URL = "https://YOUR_BACKEND_NAME.onrender.com";

export const onRequest: PagesFunction = async (context) => {
  const url = new URL(context.request.url);
  const target = BACKEND_URL + url.pathname + url.search;

  const headers = new Headers(context.request.headers);
  headers.set("X-Forwarded-Host", url.hostname);

  const init: RequestInit = {
    method: context.request.method,
    headers,
  };

  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    init.body = context.request.body;
    // @ts-ignore — duplex is required for streaming request bodies
    init.duplex = "half";
  }

  const response = await fetch(target, init);

  const responseHeaders = new Headers(response.headers);
  responseHeaders.delete("set-cookie");
  for (const cookie of response.headers.getAll("set-cookie")) {
    responseHeaders.append("set-cookie", cookie);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders,
  });
};
