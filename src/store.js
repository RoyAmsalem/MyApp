// Persistence for each client's crawled catalog (one JSON file per client).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, "..");
const DATA_DIR = path.join(ROOT, "data");

const cache = new Map();

export function loadClients() {
  const file = path.join(ROOT, "clients.json");
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  // A real site to test on, set on the server without editing files: TEST_SITE_URL (+ TEST_SITE_NAME).
  // It becomes the client "site"; the server crawls it on start.
  if (process.env.TEST_SITE_URL && !list.some((c) => c.id === "site")) {
    list.push({ id: "site", name: process.env.TEST_SITE_NAME || new URL(process.env.TEST_SITE_URL).hostname, baseUrl: process.env.TEST_SITE_URL, maxPages: Number(process.env.TEST_SITE_MAX_PAGES || 400) });
  }
  return list;
}

export function getClient(id) {
  return loadClients().find((c) => c.id === id) || null;
}

export function loadCatalog(clientId) {
  if (cache.has(clientId)) return cache.get(clientId);
  const file = path.join(DATA_DIR, `${clientId}.json`);
  if (!fs.existsSync(file)) return null;
  const catalog = JSON.parse(fs.readFileSync(file, "utf8"));
  cache.set(clientId, catalog);
  return catalog;
}

export function saveCatalog(catalog) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const file = path.join(DATA_DIR, `${catalog.clientId}.json`);
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(catalog, null, 2));
  fs.renameSync(tmp, file);
  cache.set(catalog.clientId, catalog);
}
