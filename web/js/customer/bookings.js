// ===================== การจองของฉัน =====================
// อ่านจากตาราง bookings (RLS ให้เห็นเฉพาะของตัวเอง) ยกเลิกผ่าน RPC cancel_my_booking
const Bookings = (() => {
  const STATUS = {
    pending: ["รอยืนยัน", "st-pending"], confirmed: ["ยืนยันแล้ว", "st-ok"], checked_in: ["กำลังพัก", "st-now"],
    checked_out: ["เช็กเอาต์แล้ว", "st-done"], cancelled: ["ยกเลิก", "st-off"],
  };
  const nights = (s, e) => Math.max(Math.round((new Date(e) - new Date(s)) / 864e5), 1);
  const fmtD = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" });

  async function load() {
    const wrap = $("#bookings-wrap");
    wrap.innerHTML = '<div class="empty">กำลังโหลด...</div>';
    const { data, error } = await sb.from("bookings")
      .select("booking_id, start_date, end_date, status, checked_in_at, checked_out_at, pets(name), rooms(room_number, room_type, price_per_night)")
      .order("start_date", { ascending: false });
    if (error) { wrap.innerHTML = ""; return toast(errMsg(error), "error"); }
    if (!data.length) { wrap.innerHTML = '<div class="empty">ยังไม่มีการจอง ไปที่ “ห้องพักและการจอง” เพื่อเลือกห้อง</div>'; return; }
    const rows = data.map((b) => {
      const n = nights(b.start_date, b.end_date);
      return { id: b.booking_id, room: `${b.rooms?.room_number ?? ""} · ${b.rooms?.room_type ?? ""}`, pet: b.pets?.name ?? "",
               range: `${fmtD(b.start_date)} – ${fmtD(b.end_date)}`, nights: n, total: n * (b.rooms?.price_per_night ?? 0), status: b.status,
               cin: b.checked_in_at, cout: b.checked_out_at };
    });
    wrap.innerHTML = tableHtml(rows, {
      cols: ["id", "room", "pet", "range", "nights", "total", "cin", "cout", "status"],
      cellFn: (c, r) => {
        if (c === "status") { const [t, k] = STATUS[r.status] || [r.status, ""]; return `<span class="st ${k}">${esc(t)}</span>`; }
        if (c === "total") return `${THB(r.total)} ฿`;
        if (c === "cin" || c === "cout") return r[c] ? esc(fmtDateTime(r[c])) : '<span class="muted">—</span>';
        return null;
      },
      actions: (r) => (["pending", "confirmed"].includes(r.status) ? `<button class="btn small danger" data-cancel="${r.id}">ยกเลิก</button>` : ""),
    }).replace("<th>id</th>", "<th>เลขที่</th>").replace("<th>room</th>", "<th>ห้อง</th>").replace("<th>pet</th>", "<th>สัตว์เลี้ยง</th>")
      .replace("<th>range</th>", "<th>ช่วงเข้าพัก</th>").replace("<th>nights</th>", "<th>คืน</th>").replace("<th>total</th>", "<th>ราคาประมาณ</th>").replace("<th>cin</th>", "<th>เช็กอินจริง</th>").replace("<th>cout</th>", "<th>เช็กเอาต์จริง</th>").replace("<th>status</th>", "<th>สถานะ</th>");
    $$("[data-cancel]", wrap).forEach((b) => b.addEventListener("click", async () => {
      if (!confirm(`ยกเลิกการจองเลขที่ ${b.dataset.cancel}?`)) return;
      const { error: e } = await sb.rpc("cancel_my_booking", { p_booking_id: Number(b.dataset.cancel) });
      if (e) return toast(e.message || errMsg(e), "error", 6000);
      toast("ยกเลิกการจองแล้ว", "success"); load();
    }));
  }
  function init() {}
  return { init, load };
})();
