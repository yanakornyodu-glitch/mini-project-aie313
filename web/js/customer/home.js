// ===================== หน้าแรก (Home) =====================
// เปิดดูได้โดยไม่ต้องเข้าสู่ระบบ ผู้ที่ยังไม่ login (anon) อ่านตาราง rooms ไม่ได้ตาม RLS
// จึงใช้ข้อมูลห้องตั้งต้นด้านล่าง (ตรงกับ 02_seed) และเมื่อลูกค้า login แล้วจะดึงราคา/จำนวนห้องจริงมาแทน
const Home = (() => {
  const GROUP = { dog: "สุนัข", cat: "แมว", small: "สัตว์เล็ก" };
  const INFO = {
    "Standard Dog": { th: "ห้องสุนัขมาตรฐาน", desc: "เหมาะกับสุนัขพันธุ์เล็กถึงกลาง มีที่นอน ชามน้ำ ชามอาหาร พาเดินเล่นเช้าเย็น", feats: ["ที่นอนพร้อมผ้าปู", "เดินเล่นวันละ 2 รอบ", "บันทึกการดูแลทุกวัน"] },
    "Deluxe Dog": { th: "ห้องสุนัขขนาดใหญ่", desc: "ห้องกว้างเป็นสองเท่า หน้าต่างบานใหญ่ เหมาะกับสุนัขพันธุ์ใหญ่หรือพี่น้องที่อยากอยู่ด้วยกัน", feats: ["พื้นที่กว้าง 2 ช่อง", "หน้าต่างรับแสงธรรมชาติ", "เดินเล่นวันละ 3 รอบ"] },
    "Cat Suite": { th: "ห้องแมว", desc: "ชั้นปีนป่ายหลายระดับ มุมซ่อนตัว และกระบะทรายแยก อยู่ปีกแมวที่เงียบ ไม่มีเสียงสุนัข", feats: ["ชั้นปีนและที่ลับเล็บ", "กระบะทรายทำความสะอาดทุกวัน", "ปีกแยกจากสุนัข"] },
    "Small Pet": { th: "ห้องสัตว์เลี้ยงตัวเล็ก", desc: "สำหรับกระต่าย แฮมสเตอร์ นก และสัตว์ตัวเล็กอื่น ๆ กรงกว้างในห้องที่ควบคุมอุณหภูมิ", feats: ["กรงกว้างพร้อมที่หลบ", "หญ้าและอาหารเฉพาะชนิด", "ห้องควบคุมอุณหภูมิ"] },
  };
  // ค่าตั้งต้น (ตรงกับ 02_seed.sql): ประเภท, กลุ่มสัตว์, ราคาต่อคืน, จำนวนห้อง
  let rooms = [
    { room_type: "Standard Dog", pet_group: "dog", price: 300, count: 10 },
    { room_type: "Deluxe Dog", pet_group: "dog", price: 550, count: 6 },
    { room_type: "Cat Suite", pet_group: "cat", price: 350, count: 8 },
    { room_type: "Small Pet", pet_group: "small", price: 200, count: 6 },
  ];
  let actions = {}, live = false;

  function card(r) {
    const i = INFO[r.room_type] || { th: r.room_type, desc: `ห้องพักสำหรับ${GROUP[r.pet_group] || "สัตว์เลี้ยง"}`, feats: [] };
    return `<article class="hm-room">
      <div class="hm-room-art">${Art.room(r)}<span class="tag">${esc(GROUP[r.pet_group] || r.pet_group)}</span></div>
      <div class="hm-room-body">
        <h3>${esc(r.room_type)}</h3>
        <p class="muted">${esc(i.th)}</p>
        <p>${esc(i.desc)}</p>
        ${i.feats.length ? `<ul>${i.feats.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
      </div>
      <div class="hm-room-foot">
        <div><b>${THB(r.price)}</b> <span class="muted">บาท/คืน</span><small>${r.count} ห้อง</small></div>
        <button class="btn primary" data-act="book">จองห้องนี้</button>
      </div>
    </article>`;
  }

  function render() {
    $("#hm-room-list").innerHTML = rooms.map(card).join("");
    const total = rooms.reduce((s, r) => s + r.count, 0);
    $("#hm-stats").innerHTML = [[total, "ห้องพัก"], [rooms.length, "ประเภทห้อง"], [8, "โรงพยาบาล Partner"], ["ทุกวัน", "บันทึกการดูแล"]]
      .map(([v, l]) => `<div><dt>${esc(String(v))}</dt><dd>${esc(l)}</dd></div>`).join("");
    // ภาพโชว์ห้อง: ใหญ่ 1 + เล็ก 2
    const pick = ["Deluxe Dog", "Cat Suite", "Small Pet"].map((t) => rooms.find((r) => r.room_type === t)).filter(Boolean);
    $("#hm-collage").innerHTML = pick.map((r, k) =>
      `<figure class="ph${k === 0 ? " big" : ""}">${Art.room(r)}<figcaption>${esc(r.room_type)} · ${THB(r.price)} บาท/คืน</figcaption></figure>`).join("");
  }

  // ลูกค้าที่ login แล้ว: ใช้ราคาต่ำสุดและจำนวนห้องจริงจากตาราง rooms
  async function refreshLive() {
    if (live || !sb || !state.customerId) return;
    const { data, error } = await sb.from("rooms").select("room_type, pet_group, price_per_night");
    if (error || !data?.length) return;
    const m = new Map();
    data.forEach((r) => {
      const x = m.get(r.room_type) || { room_type: r.room_type, pet_group: r.pet_group, price: Infinity, count: 0 };
      x.price = Math.min(x.price, Number(r.price_per_night)); x.count++; m.set(r.room_type, x);
    });
    const order = Object.keys(INFO);
    rooms = [...m.values()].sort((a, b) => (order.indexOf(a.room_type) + 1 || 99) - (order.indexOf(b.room_type) + 1 || 99) || a.price - b.price);
    live = true;
    $("#hm-rooms-note").textContent = "ราคาเริ่มต้นต่อคืนและจำนวนห้องจากระบบจริง เลือกวันที่บนแปลนเพื่อดูห้องว่าง";
    render();
  }

  function setUser(name) {
    $("#hm-guest").classList.toggle("hidden", !!name);
    $("#hm-member").classList.toggle("hidden", !name);
    if (name) { $("#hm-name").textContent = name; $("#hm-av").textContent = name.trim().replace(/^[เแโใไ]/, "").charAt(0).toUpperCase(); }
    else live = false;
  }

  function show() { window.scrollTo(0, 0); refreshLive(); }

  // acts: { book, login, register, app } — ปุ่มทั้งหน้าใช้ data-act เดียวกัน (รวมการ์ดห้องที่สร้างใหม่)
  function init(acts) {
    actions = acts;
    render();
    $("#home-view").addEventListener("click", (e) => {
      const s = e.target.closest("[data-scroll]");
      if (s) return document.getElementById(s.dataset.scroll)?.scrollIntoView({ behavior: "smooth", block: "start" });
      const a = e.target.closest("[data-act]");
      if (!a) return;
      if (a.dataset.act === "top") return window.scrollTo({ top: 0, behavior: "smooth" });
      actions[a.dataset.act]?.();
    });
  }

  return { init, show, setUser };
})();
