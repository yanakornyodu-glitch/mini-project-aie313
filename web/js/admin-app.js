// ===================== หลังบ้าน (admin.html) =====================
// ไม่มีหน้า login ของตัวเอง: ทุกคนเข้าสู่ระบบที่หน้าเดียวกับลูกค้า (index.html)
// ถ้าบัญชีมี role = admin หน้าลูกค้าจะพามาที่นี่ แล้วหน้านี้ตรวจ session + role ซ้ำอีกครั้ง
//   ไม่มี session -> กลับไป index.html · role ไม่ใช่ admin -> หน้า "ไม่มีสิทธิ์"
// ความปลอดภัยจริงอยู่ที่ RLS ในฐานข้อมูล การตรวจในหน้าเว็บเป็นแค่ทางเข้า
let currentPage = "dashboard";

const toLogin = () => location.replace("index.html");
function setMsg(sel, text, kind = "") { const el = $(sel); el.textContent = text || ""; el.className = "msg-line " + kind; }

function showView(name) {
  ["setup", "denied", "app"].forEach((v) => $(`#${v}-view`).classList.toggle("hidden", v !== name));
}

// ---------- ยังไม่มีค่าเชื่อมต่อ (config.js ว่าง): กรอก Project URL / Publishable key ----------
async function onSetupSubmit(e) {
  e.preventDefault();
  $("#setup-btn").disabled = true; setMsg("#setup-msg", "กำลังตรวจสอบการเชื่อมต่อ...");
  try {
    const { url, key } = await Connect.validateAndProbe(e.target.url.value, e.target.key.value);
    Connect.save(url, key);
    setMsg("#setup-msg", "✓ เชื่อมต่อสำเร็จ กำลังไปหน้าเข้าสู่ระบบ...", "ok");
    setTimeout(toLogin, 600);
  } catch (err) { setMsg("#setup-msg", "⛔ " + err.message, "err"); }
  finally { $("#setup-btn").disabled = false; }
}

// เรียกจากหน้า "ตั้งค่า" (ใช้ได้เมื่อค่าเชื่อมต่อมาจากเบราว์เซอร์ ไม่ใช่จาก config.js)
async function changeProject() {
  if (!await confirmBox("ระบบจะออกจากระบบและลบค่าเชื่อมต่อที่จำไว้ในเบราว์เซอร์นี้", { title: "เปลี่ยนโปรเจกต์ Supabase?", ok: "เปลี่ยนโปรเจกต์" })) return;
  try { await sb?.auth.signOut(); } catch { /* ignore */ }
  Connect.clear();
  location.replace("admin.html");
}

// ---------- เข้าสู่แอป (เฉพาะ admin) ----------
async function enterApp(session) {
  state.user = session.user;
  const { data } = await sb.from("users").select("user_id, full_name, role, email").eq("auth_id", session.user.id).maybeSingle();
  state.profile = data;
  if (data?.role !== "admin") {
    $("#denied-email").textContent = session.user.email;
    return showView("denied");
  }
  const shown = data.full_name || session.user.email;
  $("#user-name").textContent = shown;
  $("#user-av").textContent = shown.trim().replace(/^[เแโใไ]/, "").charAt(0).toUpperCase();   // ข้ามสระหน้าของชื่อไทย
  $("#user-role").textContent = "admin";
  showView("app");

  // หน้าลูกค้าส่ง ?welcome=1 มาเมื่อเพิ่งกดลิงก์ยืนยันอีเมล
  if (new URLSearchParams(location.search).has("welcome")) {
    history.replaceState(null, "", location.pathname);
    toast("ยืนยันอีเมลสำเร็จ คุณได้รับสิทธิ์ Admin แล้ว", "success", 7000);
  }
  goto(currentPage);
  warnIfAutoconfirm();
}

// เตือนถ้าโปรเจกต์ปิด Confirm email (ใครสมัครด้วยอีเมลผู้ดูแลก็ได้เป็น admin ทันที)
async function warnIfAutoconfirm() {
  const s = Connect.loadSaved();
  try {
    if ((await Connect.probe(s.url, s.key)).autoconfirm)
      toast("⚠️ โปรเจกต์นี้ปิด Confirm email อยู่ — แนะนำให้เปิดที่ Supabase → Authentication → Sign In / Providers → Email", "error", 10000);
  } catch { /* ออฟไลน์: ข้าม */ }
}

function goto(page) {
  currentPage = page;
  $$("#nav button").forEach((b) => b.classList.toggle("active", b.dataset.page === page));
  $$(".page").forEach((p) => p.classList.toggle("hidden", p.id !== "page-" + page));
  if (page === "dashboard") Dashboard.load();
  if (page === "data") Crud.open();
  if (page === "views") Views.load();
  if (page === "chat") Chat.open();
  if (page === "admin") Admin.load();
  if (page === "settings") Settings.load();
}

// ---------- เริ่มต้น ----------
async function main() {
  $("#setup-form").addEventListener("submit", onSetupSubmit);
  Crud.init(); Views.init(); Chat.init(); Settings.init();
  $$("#nav button").forEach((b) => b.addEventListener("click", () => goto(b.dataset.page)));
  const out = () => sb.auth.signOut();
  $("#logout-btn").addEventListener("click", out);
  $("#denied-logout").addEventListener("click", out);

  const saved = Connect.loadSaved();
  if (!saved) return showView("setup");
  Connect.client(saved.url, saved.key);
  sb.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") toLogin(); });
  const { data } = await sb.auth.getSession();
  if (!data.session) return toLogin();
  await enterApp(data.session);
}

document.addEventListener("DOMContentLoaded", main);
