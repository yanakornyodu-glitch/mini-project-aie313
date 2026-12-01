// ===================== หน้าลูกค้า (index.html): ตัวควบคุมหลัก =====================
// ลูกค้าไม่ต้องกรอก Project URL — ใช้ค่าที่ admin ตั้งไว้ (config.js หรือที่บันทึกในเบราว์เซอร์)
// หน้านี้เป็นหน้าเข้าสู่ระบบเดียวของทั้งระบบ: ถ้าบัญชีมี role = admin (ตามฐานข้อมูล) จะพาไป admin.html
let currentPage = "rooms";

const adminEmails = () => (CONFIG.ADMIN_EMAILS || []).map((e) => String(e).trim().toLowerCase()).filter(Boolean);
const isAdminEmail = (email) => adminEmails().includes(String(email || "").trim().toLowerCase());

let connected = false;

function showView(name) {
  ["off", "home", "auth", "notcust", "app"].forEach((v) => $(`#${v}-view`).classList.toggle("hidden", v !== name));
}

// หน้าแรก: ทุกคนเปิดได้ · ปุ่ม "จองห้องพัก" -> ลูกค้าที่ login แล้วไปแปลนห้อง, ยังไม่ login ไปหน้าเข้าสู่ระบบ
function openHome() { showView("home"); Home.show(); }
function openAuth(tab) {
  if (!connected) return showView("off");
  showView("auth"); AuthUI.showForms(); AuthUI.switchTab(tab); window.scrollTo(0, 0);
}
function openApp(page) { showView("app"); goto(page || currentPage); window.scrollTo(0, 0); }
const bookNow = () => (state.customerId ? openApp("rooms") : openAuth("login"));

async function enterApp(session) {
  // getSession() กับเหตุการณ์ SIGNED_IN อาจเรียกพร้อมกันตอนโหลดหน้า -> ทำครั้งเดียวต่อบัญชี
  if (state.user?.id === session.user.id) return;
  state.user = session.user;
  const [{ data: prof }, cid] = await Promise.all([
    sb.from("users").select("user_id, full_name, role, email").eq("auth_id", session.user.id).maybeSingle(),
    sb.rpc("current_customer_id"),
  ]);
  state.profile = prof;
  // ผู้ดูแลระบบ -> หลังบ้าน (ตัดสินจาก role ในฐานข้อมูล ไม่ใช่จากรายชื่อใน config.js)
  if (prof?.role === "admin") return location.replace("admin.html" + (cameFromEmailLink ? "?welcome=1" : ""));
  if (isAdminEmail(session.user.email))
    toast("อีเมลนี้เป็นอีเมลผู้ดูแล แต่บัญชียังไม่ได้รับสิทธิ์ Admin — ตรวจว่าอีเมลอยู่ในตาราง admin_emails และยืนยันอีเมลแล้ว", "error", 9000);
  state.customerId = cid.data ?? null;
  if (!state.customerId) return showView("notcust");   // บัญชีทีมงานไม่ใช้หน้านี้
  const shown = prof?.full_name || session.user.email;
  $("#user-name").textContent = shown;
  $("#user-av").textContent = shown.trim().replace(/^[เแโใไ]/, "").charAt(0).toUpperCase();   // ข้ามสระหน้าของชื่อไทย
  Home.setUser(shown);
  showView("app");
  if (cameFromEmailLink && !enterApp.welcomed) { enterApp.welcomed = true; toast("ยืนยันอีเมลสำเร็จ ยินดีต้อนรับ", "success", 6000); }
  await Pets.load();
  goto(currentPage);
}

function goto(page) {
  if (page === "home") return openHome();
  currentPage = page;
  $$("#nav button").forEach((b) => b.classList.toggle("active", b.dataset.page === page));
  $$(".page").forEach((p) => p.classList.toggle("hidden", p.id !== "page-" + page));
  if (page === "rooms") Rooms.open();
  if (page === "bookings") Bookings.load();
  if (page === "pets") Pets.render();
}

async function main() {
  AuthUI.bind();
  // พิมพ์อีเมลผู้ดูแลในฟอร์มเข้าสู่ระบบ -> บอกว่าจะไปหน้าหลังบ้าน
  const loginEmail = $("#login-form").email;
  const hint = () => $("#admin-hint").classList.toggle("hidden", !isAdminEmail(loginEmail.value));
  loginEmail.addEventListener("input", hint); hint();
  Pets.init(); Rooms.init(); Bookings.init();
  Home.init({ book: bookNow, login: () => openAuth("login"), register: () => openAuth("register"), app: () => openApp() });
  $$("#nav button").forEach((b) => b.addEventListener("click", () => goto(b.dataset.page)));
  $("#app-logo").addEventListener("click", openHome);
  $("#auth-home").addEventListener("click", openHome);
  $("#off-home").addEventListener("click", openHome);
  const out = () => sb.auth.signOut();
  $("#logout-btn").addEventListener("click", out);
  $("#notcust-logout").addEventListener("click", out);

  const saved = Connect.loadSaved();
  if (!saved) return openHome();          // ยังไม่ได้เชื่อม Supabase: หน้าแรกยังเปิดได้ ปุ่มจองจะแจ้งว่ายังไม่เปิดบริการ
  connected = true;
  Connect.client(saved.url, saved.key);
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") { state.user = state.profile = state.customerId = null; Home.setUser(null); openHome(); }
    else if (event === "SIGNED_IN" && session) setTimeout(() => enterApp(session), 0);
  });
  const { data } = await sb.auth.getSession();
  if (data.session) await enterApp(data.session); else openHome();
}
document.addEventListener("DOMContentLoaded", main);
