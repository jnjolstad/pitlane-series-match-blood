// Cloudflare Worker for the Series Match preview. Serves the static demo from
// Static Assets and adds security and noindex headers to every response,
// including assets, API-style paths and 404 pages.
const SECURITY_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
};

function withHeaders(response) {
  const out = new Response(response.body, response);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) out.headers.set(name, value);
  return out;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return withHeaders(new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } }));
    }
    // No server-side API: collections are matched in the browser only.
    if (url.pathname.startsWith("/api/")) {
      return withHeaders(
        new Response(JSON.stringify({ error: "not_found", message: "Series Match has no server API. Matching runs in your browser." }), {
          status: 404,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        }),
      );
    }
    const asset = await env.ASSETS.fetch(request);
    if (asset.status === 404) {
      const notFound = await env.ASSETS.fetch(new Request(new URL("/404.html", url), { method: "GET" }));
      return withHeaders(new Response(request.method === "HEAD" ? null : notFound.body, {
        status: 404,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }));
    }
    return withHeaders(asset);
  },
};
