// ===================== หน้าจัดการผู้ใช้ (เฉพาะ admin) =====================
// เปลี่ยน role ผ่าน RPC admin_set_role ซึ่งตรวจสิทธิ์ admin ในฐานข้อมูลอีกชั้น (ไม่เชื่อแค่ปุ่มที่ซ่อนในหน้าเว็บ)
const Admin = (() => {
  const ROLES = ["customer", "staff", "admin"];

  async function load() {
    const wrap = $("#admin-table-wrap");
    wrap.innerHTML = '<div class="empty">กำลังโหลด...</div>';
    const { data, error } = await sb.from("users").select("user_id, full_name, email, role, auth_id, created_at").order("user_id");
    if (error) { wrap.innerHTML = ""; return toast(errMsg(error), "error"); }

    const me = state.profile?.user_id;
    wrap.innerHTML = tableHtml(data, {
      cols: ["user_id", "full_name", "email", "login", "role", "created_at"],
      cellFn: (col, r) => {
        if (col === "login") return r.auth_id
          ? '<span class="dot"></span>มีบัญชีล็อกอิน' : '<span class="dot off"></span><span class="muted">ข้อมูลจำลอง (ล็อกอินไม่ได้)</span>';
        if (col === "role") return `<select class="role-select" data-uid="${r.user_id}" ${r.user_id === me ? "disabled title='เปลี่ยน role ของตัวเองไม่ได้'" : ""}>` +
          ROLES.map((x) => `<option ${x === r.role ? "selected" : ""}>${x}</option>`).join("") + "</select>";
        return null;
      },
    });

    $$(".role-select", wrap).forEach((sel) => {
      const before = sel.value;
      sel.addEventListener("change", async () => {
        const { error: e } = await sb.rpc("admin_set_role", { p_user_id: Number(sel.dataset.uid), p_role: sel.value });
        if (e) { toast(errMsg(e), "error", 6000); sel.value = before; return; }
        toast(`เปลี่ยน role เป็น ${sel.value} แล้ว`, "success");
        load();
      });
    });
  }

  return { load };
})();
