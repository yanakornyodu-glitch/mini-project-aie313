// ===================== ห้องพัก: แปลนอาคาร + ตรวจห้องว่าง + จอง =====================
// ใช้ RPC rooms_availability(เริ่ม, สิ้นสุด) ซึ่งคืนเฉพาะ ว่าง/ไม่ว่าง (ไม่เปิดเผยข้อมูลลูกค้าคนอื่น)
// และ book_room(...) ซึ่งตรวจเงื่อนไขทั้งหมดในฐานข้อมูล
// แปลนสร้างจากข้อมูลจริง: แต่ละ pet_group เป็น "ปีก" หนึ่งปีก ห้องแต่ละประเภทแบ่งครึ่งไว้สองฝั่งทางเดิน
const Rooms = (() => {
  let rows = [], petId = null, selId = null, pending = null;
  const booked = new Set();   // สัตว์ที่เพิ่งจองในช่วงวันที่นี้ (ใน session นี้) ใช้เลือกตัวถัดไปให้อัตโนมัติ
  const GROUP_TH = { dog: "สุนัข", cat: "แมว", small: "สัตว์เล็ก" };
  const WING = ["A", "B", "C", "D"];
  const groupOf = (t) => (t === "dog" ? "dog" : t === "cat" ? "cat" : "small");
  const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
  const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const nightsOf = (s, e) => Math.max(Math.round((new Date(e) - new Date(s)) / 864e5), 1);   // ตรงกับ v_booking_detail
  const fmtD = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" });
  const wide = (r) => /deluxe/i.test(r.room_type || "");
  const units = (list) => list.reduce((t, r) => t + (wide(r) ? 2 : 1), 0);
  const byNumber = (a, b) => a.room_number.localeCompare(b.room_number, undefined, { numeric: true });
  const curPet = () => Pets.all().find((p) => p.pet_id === petId) || null;

  // สถานะของห้องเทียบกับสัตว์ที่เลือก: free | busy | off | mis (ไม่เหมาะกับสัตว์ตัวนี้)
  function stat(r) {
    const pet = curPet();
    if (pet && r.pet_group !== groupOf(pet.type)) return "mis";
    if (r.reason === "maintenance") return "off";
    return r.is_available ? "free" : "busy";
  }

  function refreshPets() {
    const pets = Pets.all();
    if (!pets.some((p) => p.pet_id === petId)) petId = pets[0]?.pet_id ?? null;
    // ปุ่มเพิ่มสัตว์เลี้ยงในหน้านี้เลย (ใช้ฟอร์มเดียวกับหน้า "สัตว์เลี้ยงของฉัน") แล้วเลือกตัวใหม่ให้อัตโนมัติ
    const add = pets.length < Pets.MAX ? '<button type="button" class="pl-add" id="pl-add"><span>+</span>เพิ่มสัตว์เลี้ยง</button>' : "";
    $("#pet-list").innerHTML = (pets.length
      ? pets.map((p) => `<button type="button" data-pet="${p.pet_id}" class="${p.pet_id === petId ? "on" : ""}" aria-pressed="${p.pet_id === petId}">${Art.pet(p.type)}<span>${esc(p.name)}<small>${esc(Pets.typeTh(p.type))} · ห้อง${GROUP_TH[groupOf(p.type)]}</small></span></button>`).join("")
      : '<p class="note">ยังไม่มีสัตว์เลี้ยง เพิ่มน้องก่อนจึงจะจองได้</p>') + add;
    $$("#pet-list [data-pet]").forEach((b) => b.addEventListener("click", () => selectPet(Number(b.dataset.pet))));
    $("#pl-add")?.addEventListener("click", () => Pets.openForm(null, (id) => selectPet(id)));
  }

  // เรียกจากหน้า "สัตว์เลี้ยงของฉัน" (ปุ่มจองห้องให้ตัวนี้) หรือเมื่อกดเลือกสัตว์ทางซ้าย
  function selectPet(id) {
    petId = id; selId = null;
    if ($("#pet-list")) { refreshPets(); if (rows.length) render(); }
  }

  async function search() {
    const s = $("#s-start").value, e = $("#s-end").value;
    if (!s || !e) return;
    if (e < s) { toast("วันที่ออกต้องไม่ก่อนวันที่เข้าพัก", "error"); return; }
    $("#plan").innerHTML = '<div class="empty">กำลังตรวจห้องว่าง...</div>';
    const { data, error } = await sb.rpc("rooms_availability", { p_start: s, p_end: e });
    if (error) { $("#plan").innerHTML = ""; return toast(error.message || errMsg(error), "error"); }
    rows = data;
    if (selId && stat(rows.find((r) => r.room_id === selId) || {}) !== "free") selId = null;
    render();
  }

  function render() {
    const pet = curPet(), grp = pet ? groupOf(pet.type) : null;
    const s = $("#s-start").value, e = $("#s-end").value;
    const mine = rows.filter((r) => !grp || r.pet_group === grp);
    const cnt = (k) => mine.filter((r) => stat(r) === k).length;
    const now = mine.filter((r) => r.room_status === "occupied").length;
    $("#s-sum").innerHTML = `<b>${nightsOf(s, e)} คืน</b> · ${fmtD(s)} – ${fmtD(e)}<br>` +
      `ว่าง ${cnt("free")} · ไม่ว่าง ${cnt("busy")} · ปิด ${cnt("off")} · มีสัตว์พักอยู่ ${now}` +
      (grp ? `<br><span class="muted">นับเฉพาะห้องสำหรับ${GROUP_TH[grp]}</span>` : "");

    const wings = ["dog", "cat", "small"].map((g) => ({ g, rooms: rows.filter((r) => r.pet_group === g) })).filter((w) => w.rooms.length);
    const biggest = wings.reduce((a, b) => (units(b.rooms) > units(a.rooms) ? b : a), wings[0]);
    $("#plan").innerHTML = wings.length
      ? wings.map((w, i) => wingHtml(w, WING[i], wings.length > 1 && w === biggest, pet)).join("") + '<div class="entry">ทางเข้า · เคาน์เตอร์รับฝาก</div>'
      : '<div class="empty">ยังไม่มีข้อมูลห้องพัก</div>';
    $$("#plan .rm[data-id]").forEach((b) => b.addEventListener("click", () => { selId = Number(b.dataset.id); render(); }));
    renderDetail(cnt("free"));
  }

  function wingHtml(w, letter, full, pet) {
    // ประเภทห้องเรียงตามราคาจากถูกไปแพง แต่ละประเภทแบ่งครึ่ง: ครึ่งแรกฝั่งบน ครึ่งหลังฝั่งล่างของทางเดิน
    const types = [...new Set(w.rooms.map((r) => r.room_type))]
      .sort((a, b) => Math.min(...w.rooms.filter((r) => r.room_type === a).map((r) => r.price_per_night)) - Math.min(...w.rooms.filter((r) => r.room_type === b).map((r) => r.price_per_night)));
    const top = [], bot = [];
    for (const t of types) {
      const rs = w.rooms.filter((r) => r.room_type === t).sort(byNumber), h = Math.ceil(rs.length / 2);
      top.push(...rs.slice(0, h)); bot.push(...rs.slice(h));
    }
    const u = Math.max(units(top), units(bot), 1);
    const fits = !pet || w.g === groupOf(pet.type);
    return `<section class="wing ${full ? "full" : ""} ${fits ? "" : "dim"}">
      <h4>ปีก ${letter} · ${GROUP_TH[w.g]}<span>${pet ? (fits ? `เหมาะกับ${esc(pet.name)}` : `ไม่เหมาะกับ${esc(pet.name)}`) : ""}</span></h4>
      <div class="wing-scroll"><div class="wing-in" style="--u:${u}">
        <div class="wrow">${top.map((r) => roomHtml(r, "top")).join("")}</div>
        <div class="corr">ทางเดิน</div>
        <div class="wrow">${bot.map((r) => roomHtml(r, "bot")).join("")}</div>
      </div></div></section>`;
  }

  function roomHtml(r, pos) {
    const k = stat(r), sel = r.room_id === selId;
    const label = { free: "ว่าง", busy: "ไม่ว่าง", off: "ปิดปรับปรุง", mis: "" }[k];
    return `<button type="button" class="rm ${pos} ${k} ${wide(r) ? "wide" : ""} ${sel ? "sel" : ""}" ${k === "free" ? `data-id="${r.room_id}"` : "disabled"}
      aria-label="ห้อง ${esc(r.room_number)} ${label}" title="${esc(r.room_type)} · ${THB(r.price_per_night)} บาทต่อคืน">
      <b>${esc(r.room_number)}</b><small>${label}</small>${r.room_status === "occupied" ? '<i class="now" title="มีสัตว์พักอยู่ตอนนี้"></i>' : ""}</button>`;
  }

  function renderDetail(freeCount) {
    const r = rows.find((x) => x.room_id === selId), pet = curPet();
    if (!r || !pet) {
      $("#fp-detail").innerHTML = `<div class="fp-empty"><b>${freeCount}</b>ห้องว่างสำหรับ${pet ? esc(pet.name) : "สัตว์เลี้ยงของคุณ"}<br>แตะห้องบนแปลนเพื่อดูรายละเอียดและจอง</div>`;
      return;
    }
    const s = $("#s-start").value, e = $("#s-end").value, n = nightsOf(s, e), price = Number(r.price_per_night);
    $("#fp-detail").innerHTML = `<div class="det-art">${Art.room(r, pet.type)}</div>
      <div class="det-in"><h3>ห้อง ${esc(r.room_number)}</h3><p class="note">${esc(r.room_type)} · ห้องสำหรับ${GROUP_TH[r.pet_group] || ""}</p>
      <dl class="sum"><dt>สัตว์เลี้ยง</dt><dd>${esc(pet.name)}</dd><dt>เข้าพัก</dt><dd>${fmtD(s)}</dd><dt>ออก</dt><dd>${fmtD(e)}</dd>
      <dt>ราคา</dt><dd>${THB(price)} × ${n} คืน</dd><dt>รวมประมาณ</dt><dd><b>${THB(price * n)} บาท</b></dd></dl>
      <button type="button" class="btn primary block" id="fp-book">จองห้อง ${esc(r.room_number)}</button></div>`;
    $("#fp-book").addEventListener("click", () => openBook(r));
  }

  function openBook(r) {
    const pet = curPet(); if (!pet) return toast("กรุณาเลือกสัตว์เลี้ยงก่อน", "error");
    const s = $("#s-start").value, e = $("#s-end").value, n = nightsOf(s, e);
    pending = { room: r, pet, s, e };
    $("#bk-room").textContent = r.room_number;
    $("#bk-art").innerHTML = Art.room(r, pet.type);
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
      if (error.code === "23P01") { selId = null; search(); }
      return;
    }
    $("#book-dialog").close();
    selId = null;
    booked.add(`${pet.pet_id}|${s}|${e}`);
    // มีสัตว์หลายตัว: อยู่หน้านี้ต่อและเลือกตัวถัดไปให้ จะได้จองห้องให้ครบในวันเดียวกัน
    const next = Pets.all().find((p) => !booked.has(`${p.pet_id}|${s}|${e}`));
    if (next) {
      petId = next.pet_id; refreshPets();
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
    $("#s-start").min = today(); $("#s-end").min = $("#s-start").value;
    search();
  }

  function init() {
    $("#search-form").addEventListener("submit", (e) => { e.preventDefault(); search(); });
    $("#s-start").addEventListener("change", () => {
      if ($("#s-end").value < $("#s-start").value) $("#s-end").value = addDays($("#s-start").value, 1);
      $("#s-end").min = $("#s-start").value; selId = null; search();
    });
    $("#s-end").addEventListener("change", () => { selId = null; search(); });
    $("#book-form").addEventListener("submit", confirmBook);
    $("#bk-cancel").addEventListener("click", () => $("#book-dialog").close());
  }
  return { init, open, refreshPets, selectPet };
})();
