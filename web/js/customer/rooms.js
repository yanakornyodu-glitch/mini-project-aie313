// ===================== ห้องพัก: ตรวจห้องว่าง + จอง =====================
// ใช้ RPC rooms_availability(เริ่ม, สิ้นสุด) ซึ่งคืนเฉพาะ ว่าง/ไม่ว่าง (ไม่เปิดเผยข้อมูลลูกค้าคนอื่น)
// และ book_room(...) ซึ่งตรวจเงื่อนไขทั้งหมดในฐานข้อมูล
const Rooms = (() => {
  let rows = [], filterType = "all", onlyFit = true, pending = null;
  const booked = new Set();   // สัตว์ที่เพิ่งจองในช่วงวันที่นี้ (ใน session นี้) ใช้เลือกตัวถัดไปให้อัตโนมัติ
  const GROUP_TH = { dog: "สุนัข", cat: "แมว", small: "สัตว์เล็ก" };
  const groupOf = (t) => (t === "dog" ? "dog" : t === "cat" ? "cat" : "small");
  const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
  const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const nightsOf = (s, e) => Math.max(Math.round((new Date(e) - new Date(s)) / 864e5), 1);   // ตรงกับ v_booking_detail
  const fmtD = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" });
  const curPet = () => Pets.all().find((p) => p.pet_id === Number($("#s-pet").value)) || null;

  function refreshPets() {
    const sel = $("#s-pet"), prev = sel.value, pets = Pets.all();
    sel.innerHTML = pets.length
      ? pets.map((p) => `<option value="${p.pet_id}">${esc(p.name)} (${esc(Pets.typeTh(p.type))})</option>`).join("")
      : '<option value="">— ยังไม่มีสัตว์เลี้ยง —</option>';
    if (prev && pets.some((p) => String(p.pet_id) === prev)) sel.value = prev;
    $("#s-hint").innerHTML = pets.length
      ? "ห้องจะถือว่าไม่ว่างตลอดช่วงวันที่เข้าพักถึงวันที่ออก (รวมวันที่ออก)"
      : 'ต้องเพิ่มสัตว์เลี้ยงก่อนจึงจะจองได้ <a href="#" class="link" id="go-pets">เพิ่มสัตว์เลี้ยง</a>';
    $("#go-pets")?.addEventListener("click", (e) => { e.preventDefault(); goto("pets"); });
  }

  async function search() {
    const s = $("#s-start").value, e = $("#s-end").value;
    if (!s || !e) return;
    if (e < s) { toast("วันที่ออกต้องไม่ก่อนวันที่เข้าพัก", "error"); return; }
    $("#key-board").innerHTML = '<div class="empty">กำลังตรวจห้องว่าง...</div>';
    const { data, error } = await sb.rpc("rooms_availability", { p_start: s, p_end: e });
    if (error) { $("#key-board").innerHTML = ""; return toast(error.message || errMsg(error), "error"); }
    rows = data; render();
  }

  function render() {
    const pet = curPet(), grp = pet ? groupOf(pet.type) : null;
    const fit = (r) => !grp || r.pet_group === grp;
    const mine = rows.filter(fit);

    // ตัวนับสถานะ (นับเฉพาะห้องที่เหมาะกับสัตว์ที่เลือก)
    const free = mine.filter((r) => r.is_available).length;
    const booked = mine.filter((r) => r.reason === "booked").length;
    const off = mine.filter((r) => r.reason === "maintenance").length;
    const occ = mine.filter((r) => r.room_status === "occupied").length;
    $("#counters").innerHTML = [
      [free, "ห้องว่างในช่วงที่เลือก", "free"], [booked, "ถูกจองในช่วงนี้", "busy"],
      [off, "ปิดปรับปรุง", "off"], [occ, "มีสัตว์พักอยู่ตอนนี้", "now"],
    ].map(([n, l, c]) => `<div class="counter ${c}"><b>${n}</b><span>${l}</span></div>`).join("") +
      (grp ? `<div class="counter-note">นับเฉพาะห้องสำหรับ${esc(GROUP_TH[grp])}</div>` : "");

    // ตัวกรองประเภทห้อง
    const types = [...new Set((onlyFit ? mine : rows).map((r) => r.room_type))];
    if (filterType !== "all" && !types.includes(filterType)) filterType = "all";
    $("#type-filter").innerHTML =
      ["all", ...types].map((t) => `<button type="button" class="chip ${t === filterType ? "on" : ""}" data-t="${esc(t)}">${t === "all" ? "ทุกประเภท" : esc(t)}</button>`).join("") +
      `<label class="chk"><input type="checkbox" id="only-fit" ${onlyFit ? "checked" : ""}> เฉพาะห้องที่เหมาะกับสัตว์ที่เลือก</label>`;
    $$("#type-filter .chip").forEach((b) => b.addEventListener("click", () => { filterType = b.dataset.t; render(); }));
    $("#only-fit").addEventListener("change", (ev) => { onlyFit = ev.target.checked; render(); });

    const shown = rows.filter((r) => (!onlyFit || fit(r)) && (filterType === "all" || r.room_type === filterType));
    $("#key-board").innerHTML = shown.length ? shown.map((r) => tag(r, fit(r))).join("") : '<div class="empty">ไม่พบห้องตามตัวกรอง</div>';
    $$("#key-board button.tag[data-id]").forEach((b) => b.addEventListener("click", () => openBook(rows.find((r) => r.room_id === +b.dataset.id))));
  }

  function tag(r, fits) {
    let cls, label, clickable = false;
    if (!fits) { cls = "t-mis"; label = `สำหรับ${GROUP_TH[r.pet_group]}`; }
    else if (r.reason === "maintenance") { cls = "t-off"; label = "ปิดปรับปรุง"; }
    else if (r.reason === "booked") { cls = "t-busy"; label = "จองแล้ว"; }
    else { cls = "t-free"; label = "ว่าง"; clickable = true; }
    const now = r.room_status === "occupied" ? '<em>มีสัตว์พักอยู่ตอนนี้</em>' : "";
    return `<button type="button" class="tag ${cls}" ${clickable ? `data-id="${r.room_id}"` : "disabled"} aria-label="ห้อง ${esc(r.room_number)} ${esc(label)}">
      <i></i><b>${esc(r.room_number)}</b><small>${esc(r.room_type)}</small><strong>${THB(r.price_per_night)} ฿<u>/คืน</u></strong><span>${esc(label)}</span>${now}</button>`;
  }

  function openBook(r) {
    const pet = curPet(); if (!pet) return toast("กรุณาเลือกสัตว์เลี้ยงก่อน", "error");
    const s = $("#s-start").value, e = $("#s-end").value, n = nightsOf(s, e);
    pending = { room: r, pet, s, e };
    $("#bk-room").textContent = r.room_number;
    $("#bk-type").textContent = r.room_type;
    $("#bk-pet").textContent = `${pet.name} (${Pets.typeTh(pet.type)})`;
    $("#bk-range").textContent = `${fmtD(s)} – ${fmtD(e)}`;
    $("#bk-nights").textContent = `${n} คืน`;
    $("#bk-total").textContent = `${THB(n * r.price_per_night)} บาท (${THB(r.price_per_night)} × ${n} คืน)`;
    AuthUI.setMsg("#bk-msg", "");
    $("#bk-ok").disabled = false;
    $("#book-dialog").showModal();
  }

  async function confirmBook(ev) {
    ev.preventDefault();
    const { room, pet, s, e } = pending;
    $("#bk-ok").disabled = true; AuthUI.setMsg("#bk-msg", "กำลังจอง...");
    const { error } = await sb.rpc("book_room", { p_pet_id: pet.pet_id, p_room_id: room.room_id, p_start: s, p_end: e });
    if (error) {
      $("#bk-ok").disabled = false;
      // ข้อความจาก book_room เป็นภาษาไทยอยู่แล้ว ยกเว้นกรณีห้องซ้อน (23P01) จากการจองพร้อมกัน
      AuthUI.setMsg("#bk-msg", error.code === "23P01" ? "ห้องนี้เพิ่งถูกจองไปในช่วงวันที่ทับกัน กรุณาเลือกห้องอื่น" : (error.message || errMsg(error)), "err");
      if (error.code === "23P01") search();
      return;
    }
    $("#book-dialog").close();
    booked.add(`${pet.pet_id}|${s}|${e}`);
    // มีสัตว์หลายตัว: อยู่หน้านี้ต่อและเลือกตัวถัดไปให้ จะได้จองห้องให้ครบในวันเดียวกัน
    const next = Pets.all().find((p) => !booked.has(`${p.pet_id}|${s}|${e}`));
    if (next) {
      $("#s-pet").value = String(next.pet_id);
      toast(`จองห้อง ${room.room_number} ให้ ${pet.name} แล้ว — เลือกห้องให้ ${next.name} ต่อได้เลย (หรือไปที่ “การจองของฉัน”)`, "success", 7000);
      return search();
    }
    toast(`จองห้อง ${room.room_number} แล้ว รอพนักงานยืนยัน`, "success", 6000);
    goto("bookings");
  }

  function open() {
    refreshPets();
    if (!$("#s-start").value) {
      const t = today();
      $("#s-start").value = t; $("#s-end").value = addDays(t, 1);
    }
    $("#s-start").min = $("#s-end").min = today();
    search();
  }

  function init() {
    $("#search-form").addEventListener("submit", (e) => { e.preventDefault(); search(); });
    $("#s-start").addEventListener("change", () => { if ($("#s-end").value < $("#s-start").value) $("#s-end").value = $("#s-start").value; $("#s-end").min = $("#s-start").value; });
    $("#s-pet").addEventListener("change", () => rows.length && render());
    $("#book-form").addEventListener("submit", confirmBook);
    $("#bk-cancel").addEventListener("click", () => $("#book-dialog").close());
  }
  return { init, open, refreshPets };
})();
