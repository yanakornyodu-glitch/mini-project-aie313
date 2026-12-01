// ===================== ตัวช่วยทั่วไป =====================
let sb = null;                       // Supabase client (สร้างใน connect.js)
const state = { user: null, profile: null, customerId: null, autoconfirm: false, signupDisabled: false, pendingEmail: null };

const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// กัน XSS: ทุกค่าที่มาจากฐานข้อมูลต้องผ่านฟังก์ชันนี้ก่อนแทรกลง HTML
const esc = (v) => String(v ?? "").replace(/[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function toast(msg, type = "info", ms = 4500) {
  const d = document.createElement("div");
  d.className = "toast " + type;
  d.textContent = msg;
  $("#toasts").appendChild(d);
  setTimeout(() => d.remove(), ms);
}

// กล่องยืนยันแทน confirm() ของเบราว์เซอร์ -> Promise<boolean>
// ข้อความใส่ผ่าน textContent จึงส่งค่าจากฐานข้อมูลเข้ามาได้โดยไม่ต้อง esc()
function confirmBox(message, { title = "ยืนยันการทำรายการ", ok = "ยืนยัน", danger = true } = {}) {
  return new Promise((resolve) => {
    const d = document.createElement("dialog");
    d.className = "ask";
    d.innerHTML = `<h3></h3><p></p><div class="actions"><button type="button" class="btn" data-v="0">ยกเลิก</button><button type="button" class="btn ${danger ? "danger-fill" : "primary"}" data-v="1"></button></div>`;
    d.querySelector("h3").textContent = title;
    d.querySelector("p").textContent = message;
    d.querySelector('[data-v="1"]').textContent = ok;
    const done = (v) => { d.close(); d.remove(); resolve(v); };
    d.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => done(b.dataset.v === "1")));
    d.addEventListener("cancel", (e) => { e.preventDefault(); done(false); });
    document.body.appendChild(d);
    d.showModal();
    d.querySelector('[data-v="0"]').focus();
  });
}

// แปลง error จาก Postgres/Supabase เป็นข้อความที่เข้าใจง่าย
function errMsg(e) {
  if (!e) return "เกิดข้อผิดพลาด";
  const map = {
    "23P01": "ห้องนี้ถูกจองในช่วงวันที่ทับกันแล้ว กรุณาเลือกห้องหรือวันที่อื่น",
    "23503": "ข้อมูลนี้ถูกอ้างอิงอยู่ในตารางอื่น (หรือค่าที่เลือกไม่มีอยู่จริง) จึงทำรายการไม่ได้",
    "23505": "ข้อมูลซ้ำกับที่มีอยู่แล้ว (ค่านี้ต้องไม่ซ้ำ)",
    "23514": "ข้อมูลไม่ผ่านเงื่อนไขของตาราง (เช่น ราคาต้องมากกว่า 0, วันสิ้นสุดต้องไม่ก่อนวันเริ่ม, เบอร์โทรต้องขึ้นต้นด้วย 0)",
    "23502": "กรุณากรอกข้อมูลที่จำเป็นให้ครบ",
    "42501": "คุณไม่มีสิทธิ์ทำรายการนี้",
  };
  const base = map[e.code];
  return base ? `${base}\n(${e.message})` : (e.message || String(e));
}

function fmtDateTime(v) {
  return new Date(v).toLocaleString("sv-SE", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" });
}
const isIsoDateTime = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v);
const THB = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 0 });

// จัดรูปแบบค่าในเซลล์ตาราง (คืนค่าเป็น HTML ที่ escape แล้ว)
function fmtCell(col, v) {
  if (v === null || v === undefined) return '<span class="muted">—</span>';
  if (typeof v === "boolean") return v ? "✓" : "✗";
  if (typeof v === "number") {
    if (/(^|_)id$/.test(col) || ["age", "nights", "quantity", "stock_qty"].includes(col)) return String(v);
    return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  if (isIsoDateTime(v)) return esc(fmtDateTime(v));
  if (typeof v === "object") return esc(JSON.stringify(v));
  return esc(v);
}

// สร้างตาราง HTML จากอาร์เรย์ของ object
// opts: { cols, cellFn(col,row) -> html, actions(row) -> html }
function tableHtml(rows, opts = {}) {
  if (!rows || !rows.length) return '<div class="empty">ไม่มีข้อมูล</div>';
  const cols = opts.cols || Object.keys(rows[0]);
  const head = cols.map((c) => `<th>${esc(c)}</th>`).join("") + (opts.actions ? "<th></th>" : "");
  const body = rows.map((r) => {
    const tds = cols.map((c) => {
      const html = opts.cellFn ? opts.cellFn(c, r) : null;
      const cell = html ?? fmtCell(c, r[c]);
      return `<td class="${typeof r[c] === "number" ? "num" : ""}">${cell}</td>`;
    }).join("");
    return `<tr>${tds}${opts.actions ? `<td class="actions">${opts.actions(r)}</td>` : ""}</tr>`;
  }).join("");
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function toCsv(rows) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return "﻿" + [cols.join(","), ...rows.map((r) => cols.map((c) => q(r[c])).join(","))].join("\r\n");
}
function download(filename, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  a.download = filename; a.click(); URL.revokeObjectURL(a.href);
}
