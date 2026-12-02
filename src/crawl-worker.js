// Runs one crawl off the main thread: parsing big store pages must not stall the HTTP server
// (chat requests and the host's health checks), especially on a small instance.
import { parentPort, workerData } from "node:worker_threads";
import { crawlClient } from "./crawler.js";

const { clientId, client, prev } = workerData;
try {
  const r = await crawlClient(clientId, {
    client, prev,
    log: (m) => parentPort.postMessage({ type: "log", m }),
    save: async (catalog) => parentPort.postMessage({ type: "catalog", catalog }),
  });
  parentPort.postMessage({ type: "done", r });
} catch (e) {
  parentPort.postMessage({ type: "error", message: String(e?.message || e) });
}
