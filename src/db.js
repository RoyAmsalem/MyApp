// Storage. One small document store with two backends:
//  - Postgres when DATABASE_URL is set (production: survives restarts and deploys)
//  - JSON files under data/db/ otherwise (local development; on a host without a disk it is temporary)
// Collections: businesses, catalogs, convs, events, health.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "data", "db");
const safe = (s) => String(s).replace(/[^\w.-]/g, "_");

let pool = null;
export const durable = () => Boolean(pool);
export const backend = () => (pool ? "postgres" : "files");

export async function init() {
  if (!process.env.DATABASE_URL) { fs.mkdirSync(DIR, { recursive: true }); return; }
  const { default: pg } = await import("pg");
  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false }, max: 5, idleTimeoutMillis: 300000, connectionTimeoutMillis: 15000, keepAlive: true });
  await pool.query(`create table if not exists docs (
    col text not null, id text not null, data jsonb not null,
    updated timestamptz not null default now(), primary key (col, id))`);
  await pool.query(`create index if not exists docs_col_updated on docs (col, updated desc)`);
  await pool.query(`create index if not exists docs_biz on docs ((data->>'biz'))`);
}

export async function get(col, id) {
  if (pool) return (await pool.query("select data from docs where col=$1 and id=$2", [col, id])).rows[0]?.data || null;
  const f = path.join(DIR, safe(col), safe(id) + ".json");
  try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; }
}

export async function put(col, id, data) {
  if (pool) { await pool.query("insert into docs (col,id,data,updated) values ($1,$2,$3,now()) on conflict (col,id) do update set data=excluded.data, updated=now()", [col, id, data]); return data; }
  const d = path.join(DIR, safe(col));
  fs.mkdirSync(d, { recursive: true });
  const f = path.join(d, safe(id) + ".json");
  fs.writeFileSync(f + ".tmp", JSON.stringify(data));
  fs.renameSync(f + ".tmp", f);
  return data;
}

export async function del(col, id) {
  if (pool) return void (await pool.query("delete from docs where col=$1 and id=$2", [col, id]));
  try { fs.unlinkSync(path.join(DIR, safe(col), safe(id) + ".json")); } catch {}
}

// Newest first. `where` matches top-level fields exactly, e.g. { biz: "acme" }.
export async function list(col, { where = null, limit = 200, since = null } = {}) {
  if (pool) {
    const args = [col]; let q = "select data from docs where col=$1";
    if (where) { args.push(where); q += ` and data @> $${args.length}`; }
    if (since) { args.push(since); q += ` and updated >= $${args.length}`; }
    args.push(limit); q += ` order by updated desc limit $${args.length}`;
    return (await pool.query(q, args)).rows.map((r) => r.data);
  }
  const d = path.join(DIR, safe(col));
  let files = [];
  try { files = fs.readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => ({ f, t: fs.statSync(path.join(d, f)).mtimeMs })); } catch { return []; }
  files.sort((a, b) => b.t - a.t);
  const out = [];
  for (const { f, t } of files) {
    if (since && t < new Date(since).getTime()) break;
    let doc; try { doc = JSON.parse(fs.readFileSync(path.join(d, f), "utf8")); } catch { continue; }
    if (where && Object.entries(where).some(([k, v]) => doc[k] !== v)) continue;
    out.push(doc);
    if (out.length >= limit) break;
  }
  return out;
}

export async function ping() {
  if (pool) await pool.query("select 1");
  return true;
}
