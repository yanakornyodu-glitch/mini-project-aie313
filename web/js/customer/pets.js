// ===================== สัตว์เลี้ยงของฉัน =====================
// RLS (pets_owner_all) ให้ลูกค้าเห็น/แก้เฉพาะสัตว์ของตัวเอง
const Pets = (() => {
  const TYPE_TH = { dog: "สุนัข", cat: "แมว", rabbit: "กระต่าย", bird: "นก", hamster: "แฮมสเตอร์", other: "อื่น ๆ" };
  let list = [], editing = null;

  async function load() {
    const { data, error } = await sb.from("pets").select("pet_id, name, type, breed, age").order("pet_id");
    if (error) return toast(errMsg(error), "error");
    list = data;
  }
  const all = () => list;
  const typeTh = (t) => TYPE_TH[t] || t;

  function render() {
    const wrap = $("#pets-wrap");
    if (!list.length) { wrap.innerHTML = '<div class="empty">ยังไม่มีสัตว์เลี้ยง กด “เพิ่มสัตว์เลี้ยง” เพื่อเริ่มจองห้อง</div>'; return; }
    wrap.innerHTML = tableHtml(list.map((p) => ({ ...p, type: typeTh(p.type) })), {
      cols: ["name", "type", "breed", "age"],
      actions: (r) => `<button class="btn small" data-edit="${r.pet_id}">แก้ไข</button><button class="btn small danger" data-del="${r.pet_id}">ลบ</button>`,
    });
    $$("[data-edit]", wrap).forEach((b) => b.addEventListener("click", () => openForm(list.find((p) => p.pet_id === +b.dataset.edit))));
    $$("[data-del]", wrap).forEach((b) => b.addEventListener("click", () => remove(+b.dataset.del)));
  }

  function openForm(p = null) {
    editing = p;
    const f = $("#pet-form");
    $("#pet-title").textContent = p ? "แก้ไขสัตว์เลี้ยง" : "เพิ่มสัตว์เลี้ยง";
    f.name.value = p?.name || ""; f.type.value = p?.type || "dog"; f.breed.value = p?.breed || ""; f.age.value = p?.age ?? "";
    $("#pet-dialog").showModal();
  }

  async function remove(id) {
    const p = list.find((x) => x.pet_id === id);
    if (!confirm(`ลบ ${p.name} ออกจากบัญชี?`)) return;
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
      const q = editing ? sb.from("pets").update(row).eq("pet_id", editing.pet_id) : sb.from("pets").insert({ ...row, customer_id: state.customerId });
      const { error } = await q;
      if (error) return toast(error.code === "23505" ? "คุณมีสัตว์เลี้ยงชื่อนี้อยู่แล้ว กรุณาใช้ชื่ออื่น" : /ไม่เกิน 10/.test(error.message) ? error.message : errMsg(error), "error", 6000);
      $("#pet-dialog").close(); toast("บันทึกแล้ว", "success");
      await load(); render(); Rooms.refreshPets();
    });
  }
  return { init, load, render, all, typeTh };
})();
