// ===================== การจองของฉัน =====================
// อ่านจากตาราง bookings (RLS ให้เห็นเฉพาะของตัวเอง) ยกเลิกผ่าน RPC cancel_my_booking
const Bookings = (() => {
  const STATUS = { pending: "รอยืนยัน", confirmed: "ยืนยันแล้ว", checked_in: "กำลังพัก", checked_out: "เช็กเอาต์แล้ว", cancelled: "ยกเลิก" };
  const UPCOMING = ["pending", "confirmed", "checked_in"];
  const STEPS = ["จองแล้ว", "ยืนยัน", "เช็กอิน", "เช็กเอาต์"];
  let data = [], filter = "all", asking = null;

  const nights = (s, e) => Math.max(Math.round((new Date(e) - new Date(s)) / 864e5), 1);
  const fmtD = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" });
  const fmtT = (v) => new Date(v).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  async function load() {
    const wrap = $("#bookings-wrap");
    wrap.innerHTML = '<div class="empty">กำลังโหลด...</div>';
    asking = null;
    // care_logs / medical_records ไม่กรองเจ้าของในหน้าเว็บ — RLS (carelogs_owner_select, medical_owner_select)
    // ส่งมาเฉพาะของการจองที่เป็นของผู้ใช้คนนี้ · ชื่อพนักงานไม่แสดง เพราะลูกค้าไม่มีสิทธิ์อ่าน staffs
    const { data: d, error } = await sb.from("bookings")
      .select(`booking_id, start_date, end_date, status, checked_in_at, checked_out_at,
        pets(name, type), rooms(room_number, room_type, price_per_night),
        care_logs(log_id, log_date, note),
        medical_records(record_id, record_date, doctor_name, diagnosis, is_emergency, treatment_cost, vet_hospitals(hospital_name, phone))`)
      .order("start_date", { ascending: false });
    if (error) { wrap.innerHTML = ""; return toast(errMsg(error), "error"); }
    data = d;
    render();
  }

  // บันทึกการดูแล + การส่งรักษา เรียงตามเวลาเป็นเส้นเดียว
  function journal(b) {
    const items = [
      ...(b.care_logs || []).map((c) => ({ t: c.log_date, html: `<p>${esc(c.note || "(ไม่มีรายละเอียด)")}</p>`, cls: "" })),
      ...(b.medical_records || []).map((m) => {
        const h = m.vet_hospitals || {};
        const who = [h.hospital_name, m.doctor_name].filter(Boolean).map(esc).join(" · ");
        return { t: m.record_date, cls: m.is_emergency ? "med emg" : "med", html: `
          <p><b>${m.is_emergency ? "ส่งรักษาแบบฉุกเฉิน" : "ส่งตรวจรักษา"}</b>${who ? ` · ${who}` : ""}</p>
          ${m.diagnosis ? `<p>วินิจฉัย: ${esc(m.diagnosis)}</p>` : ""}
          <p class="muted">ค่ารักษา ${THB(m.treatment_cost)} บาท${h.phone ? ` · โทร ${esc(h.phone)}` : ""}</p>` };
      }),
    ].sort((a, b) => new Date(a.t) - new Date(b.t));
    if (!items.length) {
      // เข้าพักแล้วแต่ยังไม่มีบันทึก: แสดงหัวข้อไว้ให้รู้ว่ามีส่วนนี้ (ก่อนเช็กอิน/ยกเลิก ไม่แสดง)
      if (!["checked_in", "checked_out"].includes(b.status)) return "";
      return `<div class="jr"><p class="jr-h">บันทึกการดูแลและการรักษา</p>
        <p class="note">ยังไม่มีบันทึก — พนักงานจะบันทึกการดูแลรายวัน และถ้ามีการส่งโรงพยาบาลจะแสดงที่นี่</p></div>`;
    }
    const meds = (b.medical_records || []).length;
    return `<details class="jr"${b.status === "checked_in" || meds ? " open" : ""}>
      <summary>บันทึกการดูแลและการรักษา <span class="muted">(${items.length})</span></summary>
      <ol>${items.map((x) => `<li class="${x.cls}"><time>${esc(fmtT(x.t))}</time><div>${x.html}</div></li>`).join("")}</ol>
    </details>`;
  }

  function card(b) {
    const n = nights(b.start_date, b.end_date), total = n * Number(b.rooms?.price_per_night ?? 0);
    const reached = [true, ["confirmed", "checked_in", "checked_out"].includes(b.status), ["checked_in", "checked_out"].includes(b.status), b.status === "checked_out"];
    const stamp = [null, null, b.checked_in_at, b.checked_out_at];
    const canCancel = ["pending", "confirmed"].includes(b.status);
    const progress = b.status === "cancelled"
      ? '<p class="note">ยกเลิกแล้ว ไม่มีค่าใช้จ่าย</p>'
      : `<ol class="prog">${STEPS.map((l, i) => `<li class="${reached[i] ? "on" : ""}"><i></i>${l}${stamp[i] ? `<small>${esc(fmtT(stamp[i]))}</small>` : ""}</li>`).join("")}</ol>`;
    const action = !canCancel ? "" : asking === b.booking_id
      ? `<div class="ask-inline"><span>ยกเลิกการจองนี้?</span><button class="btn small danger-fill" data-yes="${b.booking_id}">ยืนยันยกเลิก</button><button class="btn small" data-no>ไม่</button></div>`
      : `<button class="btn small danger" data-ask="${b.booking_id}">ยกเลิกการจอง</button>`;
    return `<article class="bk panel s-${esc(b.status)}">
      <div class="bk-pet">${Art.pet(b.pets?.type)}</div>
      <div class="bk-main">
        <div class="bk-title"><h3>ห้อง ${esc(b.rooms?.room_number ?? "")} <span class="muted">· ${esc(b.rooms?.room_type ?? "")}</span></h3><span class="st st-${esc(b.status)}">${esc(STATUS[b.status] || b.status)}</span>${(b.medical_records || []).length ? '<span class="st st-med">มีการส่งรักษา</span>' : ""}</div>
        <p class="muted">${esc(b.pets?.name ?? "")} · ${fmtD(b.start_date)} – ${fmtD(b.end_date)} · ${n} คืน</p>
        ${progress}
      </div>
      <div class="bk-side"><span class="note">เลขที่ ${b.booking_id}</span><b>${THB(total)} ฿</b>${action}</div>
      ${journal(b)}
    </article>`;
  }

  function render() {
    const wrap = $("#bookings-wrap");
    if (!data.length) { wrap.innerHTML = '<div class="panel empty">ยังไม่มีการจอง ไปที่ “ห้องพักและการจอง” เพื่อเลือกห้องบนแปลน</div>'; return; }
    const list = data.filter((b) => filter === "all" || (filter === "up" ? UPCOMING.includes(b.status) : !UPCOMING.includes(b.status)));
    wrap.innerHTML = list.length ? list.map(card).join("") : '<div class="panel empty">ไม่มีการจองในหมวดนี้</div>';
    $$("[data-ask]", wrap).forEach((b) => b.addEventListener("click", () => { asking = Number(b.dataset.ask); render(); }));
    $$("[data-no]", wrap).forEach((b) => b.addEventListener("click", () => { asking = null; render(); }));
    $$("[data-yes]", wrap).forEach((b) => b.addEventListener("click", () => cancel(Number(b.dataset.yes), b)));
  }

  async function cancel(id, btn) {
    btn.disabled = true;
    const { error } = await sb.rpc("cancel_my_booking", { p_booking_id: id });
    if (error) { btn.disabled = false; return toast(error.message || errMsg(error), "error", 6000); }
    toast(`ยกเลิกการจองเลขที่ ${id} แล้ว`, "success");
    load();
  }

  function init() {
    $$("#bk-filter button").forEach((b) => b.addEventListener("click", () => {
      filter = b.dataset.f;
      $$("#bk-filter button").forEach((x) => x.classList.toggle("on", x === b));
      asking = null; render();
    }));
  }
  return { init, load };
})();
