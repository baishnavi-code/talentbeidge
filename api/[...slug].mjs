// Vercel serverless entry: every /api/* request lands here (catch-all route).
// Locally, server.mjs calls handleApi directly instead.
import { store } from "../backend/store.mjs";
import { handleApi } from "../backend/api.mjs";

export default async function handler(req, res) {
  await store.init();
  const url = new URL(req.url, "http://localhost");
  return handleApi(req, res, url);
}
