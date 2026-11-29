// ===================== การเชื่อมต่อ Supabase (ใช้ร่วมกันทั้งหน้าลูกค้า index.html และหน้า admin.html) =====================
// ลำดับการหาค่าเชื่อมต่อ: config.js ก่อน (ค่าที่ deploy ไว้ ทุกเครื่องเหมือนกัน)
// ถ้า config.js ว่าง จึงใช้ค่าที่จำไว้ใน localStorage ของเบราว์เซอร์ (กรอกที่ admin.html)
// ⚠️ ใช้ได้เฉพาะ Publishable key เท่านั้น (ห้าม Secret key / service_role)
const LS_KEY = "pawhouse_supabase";

const Connect = (() => {
  const fromConfig = () => !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_KEY && !checkKey(CONFIG.SUPABASE_KEY));

  function loadSaved() {
    if (fromConfig()) return { url: normalizeUrl(CONFIG.SUPABASE_URL), key: CONFIG.SUPABASE_KEY };
    try {
      const s = JSON.parse(localStorage.getItem(LS_KEY) || "null");
      if (s?.url && s?.key && !checkKey(s.key)) return s;
    } catch { /* ignore */ }
    return null;
  }
  const save = (url, key) => localStorage.setItem(LS_KEY, JSON.stringify({ url, key }));
  const clear = () => localStorage.removeItem(LS_KEY);

  function normalizeUrl(raw) {
    let u = String(raw || "").trim().replace(/\/+$/, "");
    u = u.replace(/\/(rest|auth|functions)\/v1.*$/i, "");                      // เผลอวาง URL ของ API ทั้งเส้น
    u = u.replace(/\/project\/([a-z0-9]{20})$/i, "https://$1.supabase.co");   // เผลอวางลิงก์ Dashboard
    return u;
  }
  function jwtRole(key) {
    try { return JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role; } catch { return null; }
  }
  // ปฏิเสธ secret / service_role เพื่อไม่ให้หลุดไปอยู่ในหน้าเว็บ
  function checkKey(key) {
    if (/^sb_secret_/i.test(key)) return "นี่คือ Secret key ห้ามใช้ในหน้าเว็บ — ใช้ Publishable key (sb_publishable_...) แทน";
    if (key.startsWith("eyJ") && jwtRole(key) === "service_role") return "นี่คือ service_role key ห้ามใช้ในหน้าเว็บ — ใช้ Publishable key (หรือ anon key) แทน";
    if (!/^sb_publishable_/i.test(key) && !key.startsWith("eyJ")) return "รูปแบบ key ไม่ถูกต้อง ควรขึ้นต้นด้วย sb_publishable_";
    return null;
  }

  // endpoint สาธารณะของ Supabase Auth: ทดสอบ URL/Key และอ่านว่าเปิด Confirm email หรือไม่
  async function probe(url, key) {
    const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? "Key ไม่ถูกต้องสำหรับโปรเจกต์นี้" : `เชื่อมต่อไม่สำเร็จ (HTTP ${r.status})`);
    const st = await r.json();
    return { autoconfirm: !!st.mailer_autoconfirm, signupDisabled: !!st.disable_signup };
  }

  // ตรวจค่าที่กรอก -> คืน {url,key} หรือโยน Error พร้อมข้อความภาษาไทย
  async function validateAndProbe(rawUrl, rawKey) {
    const url = normalizeUrl(rawUrl), key = String(rawKey || "").trim();
    if (!/^https?:\/\/[^\s/]+$/i.test(url)) throw new Error("Project URL ไม่ถูกต้อง ตัวอย่าง: https://xxxxxxxx.supabase.co");
    const bad = checkKey(key);
    if (bad) throw new Error(bad);
    try { state.autoconfirm = (await probe(url, key)).autoconfirm; }
    catch (err) { throw err instanceof TypeError ? new Error("เชื่อมต่อไม่ได้ ตรวจ Project URL และอินเทอร์เน็ต") : err; }
    return { url, key };
  }

  function client(url, key) { sb = supabase.createClient(url, key); return sb; }

  return { fromConfig, loadSaved, save, clear, normalizeUrl, checkKey, probe, validateAndProbe, client };
})();
