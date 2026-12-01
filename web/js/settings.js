// ===================== หน้าตั้งค่า (เฉพาะ admin) =====================
// ดูการเชื่อมต่อ, ดาวน์โหลด config.js, จัดการอีเมลผู้ดูแล (ตาราง admin_emails — RLS อนุญาตเฉพาะ admin)
const Settings = (() => {
  const maskKey = (k) => (k.length > 22 ? k.slice(0, 18) + "…" + k.slice(-4) : k);

  async function loadEmails() {
    const wrap = $("#ae-list");
    const { data, error } = await sb.from("admin_emails").select("email, added_at").order("added_at");
    if (error) { wrap.innerHTML = ""; return toast(errMsg(error), "error"); }
    wrap.innerHTML = data.length
      ? tableHtml(data, { actions: (r) => `<button class="btn small danger" data-del="${esc(r.email)}">ลบ</button>` })
      : '<div class="empty">ยังไม่มีอีเมล — ตอนนี้ผู้ที่ยืนยันอีเมลเป็นคนแรกจะได้เป็น Admin (โหมดเริ่มต้น)</div>';
    $$("[data-del]", wrap).forEach((b) => b.addEventListener("click", async () => {
      if (!await confirmBox(`ลบ ${b.dataset.del} ออกจากอีเมลผู้ดูแล (ไม่ได้ลด role ของผู้ใช้ที่เป็น admin อยู่แล้ว ให้ไปเปลี่ยนที่หน้าจัดการผู้ใช้)`, { title: "ลบอีเมลผู้ดูแล?", ok: "ลบ" })) return;
      const { error: e } = await sb.from("admin_emails").delete().eq("email", b.dataset.del);
      if (e) return toast(errMsg(e), "error");
      toast("ลบแล้ว", "success"); loadEmails();
    }));
  }

  function buildConfigJs() {
    const s = Connect.loadSaved();
    const emails = [...new Set([...(CONFIG.ADMIN_EMAILS || []), state.profile?.email].filter(Boolean).map((e) => e.toLowerCase()))];
    return `// สร้างจากหน้า "ตั้งค่า" ของ PawHouse & Stay — วางทับ web/js/config.js แล้ว deploy ใหม่\n` +
      `// ⚠️ ห้ามใส่ Secret key / service_role / API key ของ LLM ในไฟล์นี้\n` +
      `const CONFIG = ${JSON.stringify({ ADMIN_EMAILS: emails, SUPABASE_URL: s?.url || "", SUPABASE_KEY: s?.key || "" }, null, 2)};\n`;
  }

  function load() {
    const s = Connect.loadSaved();
    $("#set-url").textContent = s?.url || "—";
    $("#set-key").textContent = s ? maskKey(s.key) : "—";
    const cfg = Connect.fromConfig();
    $("#set-source").textContent = cfg
      ? "ค่านี้มาจาก web/js/config.js — ทุกเครื่องที่เปิดเว็บใช้ค่าเดียวกัน ถ้าจะเปลี่ยนโปรเจกต์ให้แก้ไฟล์นั้นแล้ว deploy ใหม่"
      : "ค่านี้จำไว้ในเบราว์เซอร์เครื่องนี้เท่านั้น ถ้าต้องการให้ลูกค้าทุกเครื่องใช้ได้ ให้ดาวน์โหลด config.js แล้ววางทับ web/js/config.js ก่อน deploy";
    $("#set-change").classList.toggle("hidden", cfg);
    loadEmails();
  }

  function init() {
    $("#ae-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = $("#ae-input").value.trim().toLowerCase();
      const { error } = await sb.from("admin_emails").insert({ email });
      if (error) return toast(error.code === "23505" ? "มีอีเมลนี้อยู่แล้ว" : errMsg(error), "error");
      $("#ae-input").value = ""; toast("เพิ่มอีเมลผู้ดูแลแล้ว", "success"); loadEmails();
    });
    $("#set-download").addEventListener("click", () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([buildConfigJs()], { type: "text/javascript;charset=utf-8" }));
      a.download = "config.js"; a.click(); URL.revokeObjectURL(a.href);
    });
    $("#set-change").addEventListener("click", () => changeProject());
  }
  return { load, init };
})();
