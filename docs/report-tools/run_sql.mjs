// รัน SQL 01->05 + analysis_queries.sql บน PGlite (Postgres ในหน่วยความจำ) เพื่อเก็บผลลัพธ์จริงไปใช้ในสไลด์/รายงาน
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import fs from "node:fs";
import path from "node:path";

const SQL = process.argv[2];
const OUT = process.argv[3];
fs.mkdirSync(OUT, { recursive: true });
const db = new PGlite({ extensions: { btree_gist } });

const stub = `
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb DEFAULT '{}'::jsonb);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
DO $$ BEGIN CREATE ROLE anon; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE authenticated; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE service_role; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
`;
await db.exec(stub);
for (const f of ["01_schema.sql", "02_seed.sql", "03_views.sql", "04_chat_functions.sql", "05_admin.sql"]) {
  let s = fs.readFileSync(path.join(SQL, f), "utf8").replace(/ALTER DATABASE postgres SET timezone[^;]*;/, "");
  try { await db.exec(s); console.log("OK", f); } catch (e) { console.log("FAIL", f, e.message); process.exit(1); }
}
await db.exec("SET timezone TO 'Asia/Bangkok'");

const result = {};
// จำนวนแถวทุกตาราง + export CSV (Dataset)
const tables = (await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`)).rows.map((r) => r.table_name);
result.counts = {};
fs.mkdirSync(path.join(OUT, "dataset"), { recursive: true });
const csvCell = (v) => { if (v === null || v === undefined) return ""; if (v instanceof Date) v = v.toISOString(); else if (typeof v === "object") v = JSON.stringify(v); v = String(v); return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
for (const t of tables) {
  const r = await db.query(`SELECT * FROM ${t}`);
  result.counts[t] = r.rows.length;
  const cols = r.fields.map((f) => f.name);
  fs.writeFileSync(path.join(OUT, "dataset", `${t}.csv`), "﻿" + [cols.join(","), ...r.rows.map((row) => cols.map((c) => csvCell(row[c])).join(","))].join("\n"));
}
const views = (await db.query(`SELECT table_name FROM information_schema.views WHERE table_schema='public' ORDER BY table_name`)).rows.map((r) => r.table_name);
result.views = {};
for (const v of views) {
  const r = await db.query(`SELECT * FROM ${v}`);
  result.views[v] = { count: r.rows.length, cols: r.fields.map((f) => f.name), sample: r.rows.slice(0, 12) };
  const cols = r.fields.map((f) => f.name);
  fs.writeFileSync(path.join(OUT, "dataset", `${v}.csv`), "﻿" + [cols.join(","), ...r.rows.map((row) => cols.map((c) => csvCell(row[c])).join(","))].join("\n"));
}

// analysis_queries.sql: แยกตามหัว "-- Qx.y"
const aq = fs.readFileSync(path.join(SQL, "analysis_queries.sql"), "utf8");
const parts = aq.split(/\n(?=-- Q\d+\.\d+)/).slice(1);
result.queries = [];
for (const p of parts) {
  const head = p.match(/-- (Q\d+\.\d+)[^\n]*/)[0].replace(/^-- /, "");
  const comment = p.split("\n").filter((l) => l.startsWith("--")).map((l) => l.replace(/^--\s?/, "")).join("\n");
  const sql = p.split("\n").filter((l) => !l.startsWith("--")).join("\n").replace(/\n-- =+[\s\S]*$/, "").trim();
  try {
    const rs = (await db.exec(sql)).filter((r) => r.fields?.length);
    rs.forEach((r, i) => result.queries.push({ head: head + (rs.length > 1 ? ` (${i + 1}/${rs.length})` : ""), comment, sql, cols: r.fields.map((f) => f.name), rows: r.rows.slice(0, 100), total: r.rows.length }));
  } catch (e) { result.queries.push({ head, comment, sql, error: e.message }); }
}
fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(result, (k, v) => (typeof v === "bigint" ? Number(v) : v), 2));
console.log("tables", result.counts);
console.log("queries", result.queries.map((q) => q.head + (q.error ? " ERROR " + q.error : ` (${q.total} rows)`)).join("\n"));
