// ===================== หน้า Chat (เรียก Edge Function "chat") =====================
// Web (หน้านี้) -> Edge Function "chat" (เก็บ API key ของ LLM ไว้ฝั่ง server) -> LLM -> Supabase (View/RPC) -> ตอบกลับ
// หน้าเว็บไม่มี API key ของ LLM และไม่มี service_role key เลย
const Chat = (() => {
  const SAMPLES = [
    "มีสินค้าอะไรบ้างที่ราคาเกิน 500 บาท",
    "ลูกค้าคนไหนใช้จ่ายมากที่สุด",
    "ยอดขายสินค้ารวมแยกตามหมวดหมู่",
    "ตอนนี้มีสัตว์เลี้ยงพักอยู่กี่ตัว",
    "โรงพยาบาลไหนรับเคสฉุกเฉินมากที่สุด",
    "สินค้าชิ้นไหนใกล้หมดสต็อก",
    "DELETE FROM bookings;",
  ];
  let loaded = false, busy = false;

  function init() {
    $("#chips").innerHTML = SAMPLES.map((s) => `<button class="chip" type="button">${esc(s)}</button>`).join("");
    $$(".chip").forEach((c) => c.addEventListener("click", () => { $("#chat-input").value = c.textContent; $("#chat-input").focus(); }));
    $("#chat-form").addEventListener("submit", (e) => { e.preventDefault(); send(); });
  }

  async function open() {
    if (loaded) return;
    loaded = true;
    addBot("สวัสดีครับ ถามข้อมูลของร้านได้เลย เช่น \"ลูกค้าคนไหนใช้จ่ายมากที่สุด\" (ภาษาไทยหรืออังกฤษ)");
    // โหลดประวัติจาก chat_logs ของผู้ใช้คนนี้ (ล่าสุด 10 รายการ)
    if (!state.profile) return;
    const { data } = await sb.from("chat_logs").select("*").eq("user_id", state.profile.user_id)
      .order("created_at", { ascending: false }).limit(10);
    (data || []).reverse().forEach((r) => {
      addUser(r.question);
      const m = addBot(r.answer || "(ไม่มีคำตอบ)", r.is_blocked);
      if (r.tool_or_sql) m.insertAdjacentHTML("beforeend",
        `<div class="evidence"><b>หลักฐาน (จากประวัติ):</b><pre>${esc(r.tool_or_sql)}</pre>${r.row_count != null ? `ผลลัพธ์ ${r.row_count} แถว` : ""}</div>`);
    });
    scroll();
  }

  const box = () => $("#chat-box");
  const scroll = () => { box().scrollTop = box().scrollHeight; };
  function addUser(text) { const d = document.createElement("div"); d.className = "msg user"; d.textContent = text; box().appendChild(d); scroll(); return d; }
  // LLM ตอบเป็น markdown แบบง่าย: escape ทั้งก้อนก่อน แล้วค่อยแปลง **ตัวหนา** และหัวข้อย่อย "* " / "- " -> "• "
  function mdLite(text) {
    return esc(text)
      .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
      .replace(/^[ \t]*[*-][ \t]+/gm, "• ");
  }
  function addBot(text, blocked = false) {
    const d = document.createElement("div"); d.className = "msg bot" + (blocked ? " blocked" : "");
    const t = document.createElement("div"); t.className = "msg-text"; t.innerHTML = mdLite(text);
    d.appendChild(t); box().appendChild(d); scroll(); return d;
  }

  function evidenceHtml(ev) {
    return (ev || []).map((e) => `
      <details class="evidence" open>
        <summary>หลักฐาน: Tool <code>${esc(e.tool)}</code> · ${e.error ? "เกิดข้อผิดพลาด" : `${e.row_count} แถว`}</summary>
        <div>พารามิเตอร์:</div><pre>${esc(JSON.stringify(e.args, null, 2))}</pre>
        ${e.error ? `<div>${esc(e.error)}</div>` : `<div class="table-wrap">${tableHtml(e.rows)}</div>`}
      </details>`).join("");
  }

  async function send(text) {
    if (busy) return;
    const question = (text ?? $("#chat-input").value).trim();
    if (!question) return;
    busy = true; $("#chat-send").disabled = true; $("#chat-input").value = "";
    addUser(question);
    const status = document.createElement("div");
    status.className = "msg status"; status.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>กำลังค้นข้อมูลจากฐานข้อมูล'; box().appendChild(status); scroll();
    try {
      const { data, error } = await sb.functions.invoke("chat", { body: { question } });
      if (error) {
        let detail = error.message;
        try { detail = (await error.context.json()).error || detail; } catch { /* ignore */ }
        throw new Error(detail);
      }
      status.remove();
      const m = addBot(data.answer || "(ไม่มีคำตอบ)", data.blocked);
      if (data.evidence?.length) m.insertAdjacentHTML("beforeend", evidenceHtml(data.evidence));
      if (data.model) m.insertAdjacentHTML("beforeend", `<div class="model-line">โมเดล ${esc(data.model)} · บันทึกใน chat_logs แล้ว</div>`);
      scroll();
    } catch (e) {
      status.remove();
      addBot("ระบบ Chat ขัดข้อง: " + (e.message || "ไม่ทราบสาเหตุ"), true);
    } finally { busy = false; $("#chat-send").disabled = false; $("#chat-input").focus(); }
  }

  // ล้างหน้าแชทเมื่อออกจากระบบ (กันประวัติของผู้ใช้คนก่อนค้าง)
  function reset() { loaded = false; busy = false; if ($("#chat-box")) $("#chat-box").innerHTML = ""; }

  return { init, open, reset };
})();
