// Vercel serverless entry for ALL /api/* routes.
// vercel.json rewrites /api/:path* -> /api/index.js?__path=:path*
// so the full original API path reaches handleApi intact.
import { store } from "../backend/store.mjs";
import { handleApi } from "../backend/api.mjs";

export default async function handler(req, res) {
  await store.init();
  const incoming = new URL(req.url, "http://localhost");
  const nested = incoming.searchParams.get("__path");
  const url = new URL(nested ? `/api/${nested}` : incoming.pathname, "http://localhost");
  for (const [key, value] of incoming.searchParams) {
    if (key !== "__path") url.searchParams.set(key, value);
  }
  return handleApi(req, res, url);
}
