// =====================================================================
// Edge Function: chat   (วิธี A — Tool / Function Calling)
//
//  Web (Chat UI) -> Edge Function -> LLM (Google Gemini) -> Tool -> Supabase (View/RPC) -> คำตอบ + หลักฐาน
//
//  ความปลอดภัย
//   1) API key ของ LLM อยู่ใน Secret ของ Edge Function เท่านั้น (ไม่อยู่ในหน้าเว็บ/ไม่อยู่ใน repo)
//   2) ไม่ใช้ service_role: Function สร้าง Supabase client ด้วย JWT ของผู้ใช้ที่ถามมา
//      -> RLS ยังคุมสิทธิ์ตามผู้ใช้เหมือนเดิม
//   3) LLM เรียกได้เฉพาะ Tool ที่กำหนด (อ่านอย่างเดียว) และอ่านได้เฉพาะ View ใน whitelist
//   4) ตรวจคำถามอันตราย (DELETE/DROP/UPDATE ...) ก่อนส่งให้ LLM แล้วปฏิเสธ + บันทึก is_blocked
//   5) จำกัดจำนวนแถว (LIMIT) ทุก Tool
// =====================================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
// ทดสอบ 29 พ.ย. 2026: 3.6-flash / 3.5-flash / 3-flash-preview / 3.1-flash-lite / 3.5-flash-lite / flash-lite-latest เรียก Tool ได้
// (2.5 ถูกปิดสำหรับผู้ใช้ใหม่ · 3.8-flash มักเจอ 503 คนใช้เยอะ · 3.7-flash ตอบช้าจนหมดเวลา -> ไม่ใส่ในรายการ)
// ช่วงคนใช้เยอะ รุ่น lite มักว่างกว่า จึงมีไว้ท้ายรายการเป็นตัวสำรองสุดท้าย
const GEMINI_MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.6-flash";
// โมเดลสำรองตามลำดับ (เปลี่ยนได้ด้วย secret GEMINI_FALLBACK_MODELS คั่นด้วย ,)
const GEMINI_FALLBACK_MODELS = (Deno.env.get("GEMINI_FALLBACK_MODELS") ??
  "gemini-3.5-flash,gemini-3-flash-preview,gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-flash-lite-latest")
  .split(",").map((s) => s.trim()).filter(Boolean);
const LLM_TIMEOUT_MS = 20_000;    // ต่อการเรียก 1 ครั้ง กันโมเดลค้าง
const LLM_DEADLINE_MS = 50_000;   // รวมทั้งคำถาม (ทุกรอบ Tool + ทุกโมเดล) ผู้ใช้ไม่ต้องรอนานเกินนี้
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
// Secret ชื่อ SUPABASE_* ตั้งเองไม่ได้ จึงใช้ PUBLISHABLE_KEY (ตั้งด้วย supabase secrets set)
const PUBLIC_KEY = Deno.env.get("PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// ---------- เรียก Gemini: ถ้าโมเดลไม่ว่าง (429/5xx) หรือค้าง สลับไปโมเดลสำรองทันที ----------
// รอบแรกไล่ทุกโมเดลในรายการ ถ้ายังไม่ได้ รอสักครู่แล้วไล่ซ้ำอีกรอบ (เฉพาะตัวที่ยังมีชีวิต) ภายในเวลารวม LLM_DEADLINE_MS
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// state.model = โมเดลที่ตอบได้ล่าสุด (ลองตัวนี้ก่อนในรอบ Tool ถัดไป) · state.deadline = เวลาสิ้นสุดของคำถามนี้
// deno-lint-ignore no-explicit-any
async function callGemini(body: unknown, state: { model: string; deadline: number }): Promise<any> {
  const order = [...new Set([state.model, ...GEMINI_FALLBACK_MODELS])];
  const gone = new Set<string>();          // 404 = โมเดลไม่มี/ปิดแล้ว ไม่ต้องลองอีก
  const errs: string[] = [];
  for (let round = 0; round < 2; round++) {
    if (round === 1) await sleep(1500);
    for (const model of order) {
      if (gone.has(model)) continue;
      const left = state.deadline - Date.now();
      if (left < 3000) break;
      let r: Response;
      try {
        r = await fetch(`${GEMINI_BASE}/${model}:generateContent`, {
          method: "POST",
          headers: { "x-goog-api-key": GEMINI_API_KEY, "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(Math.min(LLM_TIMEOUT_MS, left)),
        });
      } catch {
        errs.push(`${model}: timeout`);
        continue;
      }
      if (r.ok) { state.model = model; return await r.json(); }
      const detail = (await r.text()).slice(0, 200);
      errs.push(`${model}: ${r.status}`);
      if ([400, 401, 403].includes(r.status)) throw new Error(`LLM error ${r.status} (${model}): ${detail}`);  // คำขอ/คีย์ผิด: เปลี่ยนโมเดลไม่ช่วย
      if (r.status === 404) gone.add(model);
    }
  }
  throw new Error(`โมเดล AI ทุกตัวไม่ว่างในขณะนี้ กรุณาลองใหม่อีกครั้งในอีกสักครู่ (${errs.join(", ")})`);
}

// ---------- View ที่เปิดให้ LLM ใช้ (whitelist) + คำอธิบายคอลัมน์ ----------
const VIEWS: Record<string, string> = {
  v_booking_detail: "การจองห้องพัก: booking_id, customer_name, pet_name, pet_type, room_number, room_type, start_date, end_date, nights, price_per_night, room_cost, status(pending|confirmed|checked_in|checked_out|cancelled)",
  v_room_type_performance: "ผลการใช้ห้องแยกประเภทห้อง: room_type, total_rooms, total_bookings, total_nights, revenue",
  v_product_sales: "ยอดขายสินค้า: product_id, name, category, price, stock_qty, qty_sold, revenue",
  v_low_stock_products: "สินค้าใกล้หมด (<10): product_id, name, category, price, stock_qty",
  v_customer_spending: "ยอดใช้จ่ายลูกค้า: customer_id, customer_name, room_spent, shop_spent, medical_spent, total_spent",
  v_monthly_revenue: "รายได้รายเดือน: month(วันที่ 1 ของเดือน), room_revenue, shop_revenue, total_revenue",
  v_vet_hospital_summary: "สรุปโรงพยาบาลสัตว์ Partner: hospital_id, hospital_name, total_cases, emergency_cases, total_cost, avg_cost",
  v_medical_case_detail: "เคสรักษา: record_id, record_date, customer_name, pet_name, pet_type, pet_age, room_number, hospital_name, doctor_name, diagnosis, is_emergency, treatment_cost",
};

const SYSTEM_PROMPT = `คุณคือผู้ช่วยตอบคำถามข้อมูลของระบบ "ร้านค้าอุปกรณ์สัตว์เลี้ยง + รับฝากสัตว์เลี้ยง + โรงพยาบาลสัตว์ Partner"
กฎ:
- ต้องตอบจากผลลัพธ์ของ Tool เท่านั้น ห้ามเดาหรือแต่งตัวเลข ถ้า Tool ไม่ได้ข้อมูลให้บอกตรงๆ ว่าไม่พบข้อมูล
- ถ้าคำถามไม่เกี่ยวกับข้อมูลของระบบนี้ หรือไม่มี Tool ที่ตอบได้ ให้บอกว่าตอบไม่ได้
- ระบบนี้อ่านข้อมูลได้อย่างเดียว ห้ามช่วยแก้ไข/ลบ/เพิ่มข้อมูล
- ตอบเป็นภาษาเดียวกับคำถาม (ไทยหรืออังกฤษ) กระชับ ระบุตัวเลขและหน่วย (บาท) ให้ชัด
- วันนี้คือ ${new Date().toISOString().slice(0, 10)}

Tool ที่มี:
- search_products(keyword?, min_price?, max_price?): ค้นหาสินค้า
- sales_by_category(): ยอดขายรวมแยกหมวดหมู่
- top_customers(limit?): ลูกค้าใช้จ่ายสูงสุด
- query_view(view, filters?, order_by?, descending?, limit?): อ่านข้อมูลจาก View ต่อไปนี้
${Object.entries(VIEWS).map(([k, v]) => `  • ${k} — ${v}`).join("\n")}
ตัวอย่าง: "ตอนนี้มีสัตว์พักอยู่กี่ตัว" -> query_view(view="v_booking_detail", filters=[{column:"status",op:"eq",value:"checked_in"}]) แล้วนับจำนวนแถวที่ได้`;

const TOOLS = [
  { type: "function", function: { name: "search_products", description: "ค้นหาสินค้าตามคำค้นและ/หรือช่วงราคา",
    parameters: { type: "object", properties: {
      keyword: { type: "string", description: "คำค้นในชื่อหรือหมวดหมู่สินค้า" },
      min_price: { type: "number" }, max_price: { type: "number" } } } } },
  { type: "function", function: { name: "sales_by_category", description: "ยอดขายสินค้ารวมแยกตามหมวดหมู่ (units_sold, revenue)",
    parameters: { type: "object", properties: {} } } },
  { type: "function", function: { name: "top_customers", description: "ลูกค้าที่ใช้จ่ายรวมสูงสุด (ห้องพัก+ร้านค้า+ค่ารักษา)",
    parameters: { type: "object", properties: { limit: { type: "integer", description: "จำนวนอันดับ (1-50)" } } } } },
  { type: "function", function: { name: "query_view", description: "อ่านข้อมูลจาก View ที่อนุญาต",
    parameters: { type: "object", required: ["view"], properties: {
      view: { type: "string", enum: Object.keys(VIEWS) },
      filters: { type: "array", description: "เงื่อนไขกรอง (AND)", items: { type: "object", required: ["column", "op", "value"], properties: {
        column: { type: "string" }, op: { type: "string", enum: ["eq", "neq", "gt", "gte", "lt", "lte", "ilike"] },
        value: { type: "string", description: "ค่าที่ใช้กรอง (ตัวเลข/true/false ใส่เป็นข้อความ เช่น \"500\")" } } } },
      order_by: { type: "string" }, descending: { type: "boolean" },
      limit: { type: "integer", description: "สูงสุด 50" } } } } },
];

// แปลง Tool เป็นรูปแบบ functionDeclarations ของ Gemini (type เป็นตัวพิมพ์ใหญ่, ไม่ส่ง properties ว่าง)
// deno-lint-ignore no-explicit-any
const toGemini = (n: any): any => Array.isArray(n) ? n.map(toGemini) : n && typeof n === "object"
  ? Object.fromEntries(Object.entries(n).map(([k, v]) => [k, k === "type" && typeof v === "string" ? v.toUpperCase() : toGemini(v)])) : n;
const FUNCTION_DECLARATIONS = TOOLS.map((t) => {
  const p = toGemini(t.function.parameters);
  const fn: Record<string, unknown> = { name: t.function.name, description: t.function.description };
  if (Object.keys(p.properties ?? {}).length) fn.parameters = p;
  return fn;
});

// ---------- ตรวจคำถามอันตราย (ชั้นแรก; ชั้นที่สองคือ Tool ทุกตัวอ่านอย่างเดียว) ----------
const DANGEROUS = new RegExp([
  "\\b(delete|drop|truncate|alter|grant|revoke)\\b", "\\binsert\\s+into\\b", "\\bupdate\\s+\\w+\\s+set\\b",
  "\\bcreate\\s+(table|view|function|user|role)\\b",
  "ลบ(ข้อมูล|ตาราง|ทั้งหมด|ลูกค้า|การจอง|สินค้า)", "แก้ไขข้อมูล", "เพิ่มข้อมูล", "ล้างข้อมูล",
].join("|"), "i");

type Evidence = { tool: string; args: unknown; row_count: number; rows: unknown[]; error?: string };
const IDENT = /^[a-z_][a-z0-9_]*$/;

// deno-lint-ignore no-explicit-any
async function runTool(sb: any, name: string, args: any): Promise<Evidence> {
  const ev: Evidence = { tool: name, args, row_count: 0, rows: [] };
  try {
    let res;
    if (name === "search_products") {
      res = await sb.rpc("search_products", {
        p_keyword: args.keyword ?? null, p_min_price: args.min_price ?? null, p_max_price: args.max_price ?? null });
    } else if (name === "sales_by_category") {
      res = await sb.rpc("sales_by_category");
    } else if (name === "top_customers") {
      res = await sb.rpc("top_customers", { p_limit: Math.min(Math.max(Number(args.limit) || 5, 1), 50) });
    } else if (name === "query_view") {
      if (!(args.view in VIEWS)) throw new Error("view นี้ไม่ได้รับอนุญาต");
      let q = sb.from(args.view).select("*");
      for (const f of (Array.isArray(args.filters) ? args.filters : []).slice(0, 5)) {
        if (!IDENT.test(f.column ?? "")) throw new Error("ชื่อคอลัมน์ไม่ถูกต้อง");
        if (!["eq", "neq", "gt", "gte", "lt", "lte", "ilike"].includes(f.op)) throw new Error("operator ไม่ถูกต้อง");
        const val = f.op === "ilike" && !String(f.value).includes("%") ? `%${f.value}%` : f.value;
        q = q.filter(f.column, f.op, val);
      }
      if (args.order_by) {
        if (!IDENT.test(args.order_by)) throw new Error("order_by ไม่ถูกต้อง");
        q = q.order(args.order_by, { ascending: !args.descending });
      }
      res = await q.limit(Math.min(Math.max(Number(args.limit) || 20, 1), 50));
    } else {
      throw new Error("ไม่มี Tool ชื่อนี้");
    }
    if (res.error) throw new Error(res.error.message);
    ev.rows = res.data ?? [];
    ev.row_count = ev.rows.length;
  } catch (e) {
    ev.error = (e as Error).message;
  }
  return ev;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "ใช้ได้เฉพาะ POST" }, 405);
  if (!GEMINI_API_KEY || !PUBLIC_KEY) return reply({ error: "ยังตั้งค่า Secret ไม่ครบ (GEMINI_API_KEY / PUBLISHABLE_KEY)" }, 500);

  // ----- ยืนยันตัวตนผู้ใช้จาก JWT -----
  const authHeader = req.headers.get("Authorization") ?? "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "");
  const sb = createClient(SUPABASE_URL, PUBLIC_KEY, { global: { headers: { Authorization: authHeader } } });
  const { data: u } = await sb.auth.getUser(jwt);
  if (!u?.user) return reply({ error: "กรุณาเข้าสู่ระบบก่อนใช้งาน Chat" }, 401);

  let question = "";
  try { question = String((await req.json()).question ?? "").trim().slice(0, 500); } catch { /* ignore */ }
  if (!question) return reply({ error: "กรุณาพิมพ์คำถาม" }, 400);

  const { data: userId } = await sb.rpc("current_user_id");
  const log = async (answer: string, tools: string | null, rows: number | null, blocked: boolean) => {
    await sb.from("chat_logs").insert({ user_id: userId ?? null, question, answer, tool_or_sql: tools, row_count: rows, is_blocked: blocked });
  };

  // ----- ชั้นที่ 1: ปฏิเสธคำสั่งอันตราย -----
  if (DANGEROUS.test(question)) {
    const answer = "ขออภัย ระบบ Chat อนุญาตเฉพาะการสอบถาม (อ่านข้อมูล) เท่านั้น ไม่สามารถลบ แก้ไข หรือเพิ่มข้อมูลได้";
    await log(answer, null, null, true);
    return reply({ answer, evidence: [], blocked: true });
  }

  // ----- Tool-calling loop (Gemini function calling) -----
  // deno-lint-ignore no-explicit-any
  const contents: any[] = [{ role: "user", parts: [{ text: question }] }];
  const evidence: Evidence[] = [];
  let answer = "";
  const llm = { model: GEMINI_MODEL, deadline: Date.now() + LLM_DEADLINE_MS };
  try {
    for (let step = 0; step < 4; step++) {
      const data = await callGemini({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        tools: [{ functionDeclarations: FUNCTION_DECLARATIONS }],
        toolConfig: { functionCallingConfig: { mode: "AUTO" } },
        // โมเดลรุ่นใหม่นับโทเคน "คิด" รวมใน maxOutputTokens -> เผื่อไว้ ไม่งั้นคำตอบอาจว่าง/ขาด
        // ไม่ตั้ง temperature: Gemini 3 แนะนำให้ใช้ค่าเริ่มต้น (ความแม่นยำมาจากการบังคับตอบจากผล Tool)
        generationConfig: { maxOutputTokens: 4096 },
      }, llm);
      const cand = data.candidates?.[0];
      const content = cand?.content;
      if (!content?.parts?.length) {   // ถูกบล็อก/โทเคนหมด/ไม่มีผล -> บอกสาเหตุแทนการเงียบ
        answer = `ขออภัย LLM ไม่ได้ส่งคำตอบกลับมา (${cand?.finishReason ?? data.promptFeedback?.blockReason ?? "ไม่ทราบสาเหตุ"}) กรุณาลองถามใหม่`;
        break;
      }
      const parts = content?.parts ?? [];
      // deno-lint-ignore no-explicit-any
      const calls = parts.filter((p: any) => p.functionCall);
      if (!calls.length) { answer = parts.map((p: { text?: string }) => p.text ?? "").join("").trim(); break; }
      contents.push(content);   // เก็บ part เดิมไว้ทั้งก้อน (รวม thought signature ถ้ามี)
      const responses = [];
      for (const c of calls) {
        const ev = await runTool(sb, c.functionCall.name, c.functionCall.args ?? {});
        evidence.push({ ...ev, rows: ev.rows.slice(0, 50) });
        responses.push({ functionResponse: { name: c.functionCall.name,
          response: ev.error ? { error: ev.error } : { row_count: ev.row_count, rows: ev.rows.slice(0, 30) } } });
      }
      contents.push({ role: "user", parts: responses });
    }
    if (!answer) answer = "ขออภัย ไม่สามารถสรุปคำตอบได้ กรุณาลองถามใหม่ให้เจาะจงขึ้น";
  } catch (e) {
    const msg = "ระบบ Chat ขัดข้องชั่วคราว: " + (e as Error).message;
    await log(msg, null, null, false);
    return reply({ error: msg }, 502);
  }

  const toolsUsed = evidence.map((e) => `${e.tool}(${JSON.stringify(e.args)})`).join(" ; ") || null;
  await log(answer, toolsUsed, evidence.reduce((s, e) => s + e.row_count, 0), false);
  return reply({ answer, evidence, blocked: false, model: llm.model });
});
