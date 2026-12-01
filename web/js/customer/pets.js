// ===================== สัตว์เลี้ยงของฉัน =====================
// RLS (pets_owner_all) ให้ลูกค้าเห็น/แก้เฉพาะสัตว์ของตัวเอง
const Pets = (() => {
  const TYPE_TH = { dog: "สุนัข", cat: "แมว", rabbit: "กระต่าย", bird: "นก", hamster: "แฮมสเตอร์", other: "อื่น ๆ" };
  const MAX = 10;   // ตรงกับ trigger pets_limit ในฐานข้อมูล
  let list = [], editing = null, afterSave = null;

  async function load() {
    const { data, error } = await sb.from("pets").select("pet_id, name, type, breed, age").order("pet_id");
    if (error) return toast(errMsg(error), "error");
    list = data;
  }
  const all = () => list;
  const typeTh = (t) => TYPE_TH[t] || t;

  function render() {
    const wrap = $("#pets-wrap");
    $("#pets-note").textContent = `${list.length} จาก ${MAX} ตัว · ชื่อสัตว์เลี้ยงในบัญชีเดียวกันต้องไม่ซ้ำกัน`;
    $("#pet-add").disabled = list.length >= MAX;
    const cards = list.map((p) => `<article class="panel pet-c">
      <div class="pet-top"><div class="pet-av">${Art.pet(p.type)}</div>
        <div><h3>${esc(p.name)}</h3><p class="muted">${esc(typeTh(p.type))} · ${esc(p.breed || "ไม่ระบุสายพันธุ์")} · ${p.age ?? "—"} ปี</p></div></div>
      <div class="row"><button class="btn small primary" data-book="${p.pet_id}">จองห้องให้${esc(p.name)}</button><button class="btn small" data-edit="${p.pet_id}">แก้ไข</button><button class="btn small danger" data-del="${p.pet_id}">ลบ</button></div>
    </article>`).join("");
    const add = list.length < MAX ? '<button class="pet-new" type="button" data-new><span>+</span>เพิ่มสัตว์เลี้ยงตัวใหม่</button>' : "";
    wrap.innerHTML = cards + add;
    $$("[data-book]", wrap).forEach((b) => b.addEventListener("click", () => { Rooms.selectPet(Number(b.dataset.book)); goto("rooms"); }));
    $$("[data-edit]", wrap).forEach((b) => b.addEventListener("click", () => openForm(list.find((p) => p.pet_id === Number(b.dataset.edit)))));
    $$("[data-del]", wrap).forEach((b) => b.addEventListener("click", () => remove(Number(b.dataset.del))));
    $("[data-new]", wrap)?.addEventListener("click", () => openForm());
  }

  // after(pet_id) เรียกหลังบันทึกสำเร็จ — ใช้ตอนเพิ่มสัตว์จากหน้าห้องพักแล้วเลือกตัวใหม่ให้ทันที
  function openForm(p = null, after = null) {
    if (!p && list.length >= MAX) return toast(`มีสัตว์เลี้ยงครบ ${MAX} ตัวแล้ว ลบตัวที่ไม่ใช้ก่อนจึงเพิ่มใหม่ได้`, "error", 6000);
    editing = p; afterSave = after;
    const f = $("#pet-form");
    $("#pet-title").textContent = p ? "แก้ไขสัตว์เลี้ยง" : "เพิ่มสัตว์เลี้ยง";
    f.name.value = p?.name || ""; f.type.value = p?.type || "dog"; f.breed.value = p?.breed || ""; f.age.value = p?.age ?? "";
    $("#pet-dialog").showModal();
  }

  async function remove(id) {
    const p = list.find((x) => x.pet_id === id);
    if (!await confirmBox(`ข้อมูลของ ${p.name} จะถูกลบออกจากบัญชี`, { title: `ลบ ${p.name}?`, ok: "ลบ" })) return;
    const { error } = await sb.from("pets").delete().eq("pet_id", id);
    if (error) return toast(error.code === "23503" ? `ลบ ${p.name} ไม่ได้ เพราะมีประวัติการจองหรือรักษาอยู่` : errMsg(error), "error", 6000);
    toast("ลบแล้ว", "success"); await load(); render(); Rooms.refreshPets();
  }

  function init() {
    $("#pet-add").addEventListener("click", () => openForm());
    $("#pet-cancel").addEventListener("click", () => $("#pet-dialog").close());
    $("#pet-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target;
      const row = { name: f.name.value.trim(), type: f.type.value, breed: f.breed.value.trim() || null, age: f.age.value === "" ? null : Number(f.age.value) };
      const q = editing ? sb.from("pets").update(row).eq("pet_id", editing.pet_id).select("pet_id")
                        : sb.from("pets").insert({ ...row, customer_id: state.customerId }).select("pet_id");
      const { data, error } = await q;
      if (error) return toast(error.code === "23505" ? "คุณมีสัตว์เลี้ยงชื่อนี้อยู่แล้ว กรุณาใช้ชื่ออื่น" : /ไม่เกิน 10/.test(error.message) ? error.message : errMsg(error), "error", 6000);
      $("#pet-dialog").close(); toast(editing ? "บันทึกแล้ว" : `เพิ่ม ${row.name} แล้ว`, "success");
      await load(); render(); Rooms.refreshPets();
      const cb = afterSave; afterSave = null;
      if (cb && data?.[0]) cb(data[0].pet_id);
    });
  }
  return { init, load, render, all, typeTh, openForm, MAX };
})();
