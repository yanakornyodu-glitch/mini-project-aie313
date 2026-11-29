// ===================== ฟอร์ม Login / Register / ยืนยันอีเมล (ใช้ร่วมกันทั้งสองหน้า) =====================
// ต้องมีองค์ประกอบ HTML id: login-form, register-form, auth-msg, auth-forms, confirm-panel, confirm-email,
// confirm-msg, resend-btn, confirm-back และปุ่ม .tab[data-auth]
const AuthUI = (() => {
  let opts = {};
  const redirectUrl = () => location.origin + location.pathname;

  function setMsg(sel, text, kind = "") { const el = $(sel); el.textContent = text || ""; el.className = "msg-line " + kind; }
  function showConfirm(email) {
    $("#auth-forms").classList.add("hidden");
    $("#confirm-panel").classList.remove("hidden");
    $("#confirm-email").textContent = email;
    setMsg("#confirm-msg", "");
    state.pendingEmail = email;
  }
  function showForms() { $("#confirm-panel").classList.add("hidden"); $("#auth-forms").classList.remove("hidden"); }
  function switchTab(name) {
    $$(".tab").forEach((x) => x.classList.toggle("active", x.dataset.auth === name));
    $("#login-form").classList.toggle("hidden", name !== "login");
    $("#register-form").classList.toggle("hidden", name !== "register");
    setMsg("#auth-msg", "");
  }

  // options: { registerGuard(email) -> ข้อความ error หรือ null, loginGuard(email) -> ข้อความ error หรือ null }
  function bind(options = {}) {
    opts = options;
    $$(".tab").forEach((t) => t.addEventListener("click", () => switchTab(t.dataset.auth)));

    $("#login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target, email = f.email.value.trim();
      const g = opts.loginGuard?.(email); if (g) return setMsg("#auth-msg", g, "err");
      setMsg("#auth-msg", "กำลังเข้าสู่ระบบ...");
      const { error } = await sb.auth.signInWithPassword({ email, password: f.password.value });
      if (!error) return setMsg("#auth-msg", "");
      if (/not confirmed/i.test(error.message)) { setMsg("#auth-msg", ""); return showConfirm(email); }
      setMsg("#auth-msg", /invalid login/i.test(error.message) ? "อีเมลหรือรหัสผ่านไม่ถูกต้อง" : error.message, "err");
    });

    $("#register-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target, email = f.email.value.trim();
      const g = opts.registerGuard?.(email); if (g) return setMsg("#auth-msg", g, "err");
      setMsg("#auth-msg", "กำลังสมัครสมาชิก...");
      const { data, error } = await sb.auth.signUp({
        email, password: f.password.value,
        options: { data: { full_name: f.full_name.value.trim() }, emailRedirectTo: redirectUrl() },
      });
      if (error) return setMsg("#auth-msg", /already registered/i.test(error.message) ? "อีเมลนี้ถูกใช้สมัครแล้ว" : error.message, "err");
      // เมื่อเปิด Confirm email แล้วสมัครซ้ำ Supabase จะคืน user ที่ identities ว่าง
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0)
        return setMsg("#auth-msg", "อีเมลนี้ถูกใช้สมัครแล้ว ลองเข้าสู่ระบบ หรือกดส่งอีเมลยืนยันอีกครั้ง", "err");
      if (data.session) return setMsg("#auth-msg", "สมัครสำเร็จ กำลังเข้าสู่ระบบ...", "ok");   // กรณีปิด Confirm email
      setMsg("#auth-msg", "");
      showConfirm(email);
    });

    let cooldown = 0;
    $("#resend-btn").addEventListener("click", async () => {
      if (cooldown > 0 || !state.pendingEmail) return;
      const { error } = await sb.auth.resend({ type: "signup", email: state.pendingEmail, options: { emailRedirectTo: redirectUrl() } });
      if (error) return setMsg("#confirm-msg", error.message, "err");
      setMsg("#confirm-msg", "ส่งอีเมลยืนยันอีกครั้งแล้ว", "ok");
      cooldown = 60; const btn = $("#resend-btn"); btn.disabled = true;
      const t = setInterval(() => {
        cooldown--; btn.disabled = cooldown > 0;
        btn.textContent = cooldown > 0 ? `ส่งอีกครั้งได้ใน ${cooldown} วินาที` : "ส่งอีเมลยืนยันอีกครั้ง";
        if (cooldown <= 0) clearInterval(t);
      }, 1000);
    });
    $("#confirm-back").addEventListener("click", showForms);
  }

  return { bind, setMsg, showConfirm, showForms, switchTab };
})();

// ลิงก์ยืนยันอีเมลพากลับมาหน้านี้พร้อม hash — จำไว้ก่อนที่ supabase-js จะลบออกจาก URL
const cameFromEmailLink = /type=(signup|email|magiclink)|access_token=/.test(location.hash + location.search);
