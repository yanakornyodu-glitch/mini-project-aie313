// ===================== หน้าจัดการข้อมูล (CRUD) =====================
// ตั้งค่าแต่ละตารางที่หนึ่งที่เดียว (config-driven) แล้วใช้ฟอร์ม/ตารางตัวเดียวกันทุกตาราง
//   type: text | number | date | datetime | select | fk | bool | textarea
//   fk  : เลือกค่าจากตารางอื่น (lookup) แสดงเป็นชื่อแทน id
//   cust: สิทธิ์ของ role customer ใน UI  'full' | 'insert' | 'none'  (สิทธิ์จริงคุมด้วย RLS ในฐานข้อมูล)
const Crud = (() => {
  const BK_STATUS = { pending: "รอยืนยัน", confirmed: "ยืนยันแล้ว", checked_in: "กำลังพัก", checked_out: "เช็กเอาต์แล้ว", cancelled: "ยกเลิก" };
  const thD = (iso, year) => new Date(iso + "T00:00:00").toLocaleDateString("th-TH", year ? { day: "numeric", month: "short", year: "2-digit" } : { day: "numeric", month: "short" });
  const shortRange = (s, e) => `${thD(s)} – ${thD(e, true)}`;
  const TABLES = {
    pets: { label: "สัตว์เลี้ยง", pk: "pet_id", cust: "full", fields: [
      { name: "customer_id", label: "เจ้าของ", type: "fk", lookup: "customers", required: true },
      { name: "name", label: "ชื่อสัตว์", type: "text", required: true, max: 50 },
      { name: "type", label: "ประเภท", type: "select", options: ["dog", "cat", "rabbit", "bird", "hamster", "other"], required: true },
      { name: "breed", label: "สายพันธุ์", type: "text", max: 50 },
      { name: "age", label: "อายุ (ปี)", type: "number", min: 0, max: 40 },
    ]},
    bookings: { label: "การจองห้องพัก", pk: "booking_id", cust: "insert", fields: [
      { name: "customer_id", label: "ลูกค้า", type: "fk", lookup: "customers", required: true },
      { name: "pet_id", label: "สัตว์เลี้ยง", type: "fk", lookup: "pets", required: true },
      { name: "room_id", label: "ห้อง", type: "fk", lookup: "rooms", required: true },
      { name: "start_date", label: "วันที่เข้าพัก", type: "date", required: true },
      { name: "end_date", label: "วันที่ออก", type: "date", required: true },
      { name: "status", label: "สถานะ", type: "select", options: ["pending", "confirmed", "checked_in", "checked_out", "cancelled"], required: true, default: "pending" },
      { name: "checked_in_at", label: "เวลาเช็กอินจริง", type: "datetime" },
      { name: "checked_out_at", label: "เวลาเช็กเอาต์จริง", type: "datetime" },
    ]},
    rooms: { label: "ห้องพัก", pk: "room_id", cust: "none", fields: [
      { name: "room_number", label: "เลขห้อง", type: "text", required: true, max: 10 },
      { name: "room_type", label: "ประเภทห้อง", type: "text", required: true, max: 50 },
      { name: "pet_group", label: "เหมาะกับสัตว์กลุ่ม", type: "select", options: ["dog", "cat", "small"], required: true, default: "small" },
      { name: "price_per_night", label: "ราคาต่อคืน (บาท)", type: "number", required: true, min: 1, step: "0.01" },
      { name: "status", label: "สถานะ", type: "select", options: ["available", "occupied", "maintenance"], required: true, default: "available" },
    ]},
    products: { label: "สินค้า", pk: "product_id", cust: "none", fields: [
      { name: "name", label: "ชื่อสินค้า", type: "text", required: true, max: 100 },
      { name: "category", label: "หมวดหมู่", type: "text", max: 50 },
      { name: "price", label: "ราคา (บาท)", type: "number", required: true, min: 0, step: "0.01" },
      { name: "stock_qty", label: "จำนวนในสต็อก", type: "number", required: true, min: 0, default: 0 },
    ]},
    orders: { label: "ใบสั่งซื้อ", pk: "order_id", cust: "insert", fields: [
      { name: "customer_id", label: "ลูกค้า", type: "fk", lookup: "customers", required: true },
      { name: "booking_id", label: "ผูกกับการจอง (ถ้ามี)", type: "fk", lookup: "bookings" },
      { name: "order_date", label: "วันที่สั่งซื้อ", type: "datetime", required: true, defaultNow: true },
      { name: "total_amount", label: "ยอดรวม (บาท) — คำนวณใหม่อัตโนมัติเมื่อแก้รายการสินค้า", type: "number", required: true, min: 0, step: "0.01", default: 0 },
    ]},
    order_items: { label: "รายการสินค้าในใบสั่งซื้อ", pk: "item_id", cust: "insert", fields: [
      { name: "order_id", label: "ใบสั่งซื้อ", type: "fk", lookup: "orders", required: true },
      { name: "product_id", label: "สินค้า", type: "fk", lookup: "products", required: true },
      { name: "quantity", label: "จำนวน", type: "number", required: true, min: 1 },
      { name: "unit_price", label: "ราคาต่อหน่วย (บาท)", type: "number", required: true, min: 0, step: "0.01" },
    ]},
    vet_hospitals: { label: "โรงพยาบาลสัตว์ Partner", pk: "hospital_id", cust: "none", fields: [
      { name: "hospital_name", label: "ชื่อโรงพยาบาล", type: "text", required: true, max: 100 },
      { name: "phone", label: "เบอร์โทร (ขึ้นต้นด้วย 0)", type: "text", max: 10 },
      { name: "address", label: "ที่อยู่", type: "text", max: 255 },
    ]},
    medical_records: { label: "ประวัติส่งตรวจรักษา", pk: "record_id", cust: "none", fields: [
      { name: "booking_id", label: "การจอง", type: "fk", lookup: "bookings", required: true },
      { name: "hospital_id", label: "โรงพยาบาล", type: "fk", lookup: "vet_hospitals", required: true },
      { name: "doctor_name", label: "สัตวแพทย์", type: "text", max: 100 },
      { name: "diagnosis", label: "การวินิจฉัย", type: "textarea" },
      { name: "is_emergency", label: "ส่งต่อแบบฉุกเฉิน", type: "bool", default: false },
      { name: "treatment_cost", label: "ค่ารักษา (บาท)", type: "number", required: true, min: 0, step: "0.01", default: 0 },
      { name: "record_date", label: "วันที่รักษา", type: "datetime", required: true, defaultNow: true },
    ]},
    care_logs: { label: "บันทึกการดูแลรายวัน", pk: "log_id", cust: "none", fields: [
      { name: "booking_id", label: "การจอง", type: "fk", lookup: "bookings", required: true },
      { name: "staff_id", label: "พนักงาน", type: "fk", lookup: "staffs", required: true },
      { name: "log_date", label: "วันที่บันทึก", type: "datetime", required: true, defaultNow: true },
      { name: "note", label: "บันทึก", type: "textarea" },
    ]},
  };

  // ตัวดึงตัวเลือกของ dropdown (FK) -> [{value,label,price?}]
  const LOOKUPS = {
    customers: async () => (await sb.from("customers").select("customer_id, users(full_name)").order("customer_id"))
      .data?.map((r) => ({ value: r.customer_id, label: `${r.customer_id} · ${r.users?.full_name ?? ""}` })) ?? [],
    pets: async () => (await sb.from("pets").select("pet_id, name, type").order("pet_id"))
      .data?.map((r) => ({ value: r.pet_id, label: `${r.pet_id} · ${r.name} (${r.type})` })) ?? [],
    rooms: async () => (await sb.from("rooms").select("room_id, room_number, room_type").order("room_number"))
      .data?.map((r) => ({ value: r.room_id, label: `${r.room_number} · ${r.room_type}` })) ?? [],
    // ล่าสุดอยู่บนสุด + บอกชื่อสัตว์/ห้อง/สถานะ จะได้เลือกการจองที่ถูกตัว (เช่น ตอนบันทึกการส่งรักษา)
    bookings: async () => (await sb.from("bookings")
      .select("booking_id, start_date, end_date, status, pets(name), rooms(room_number)")
      .order("booking_id", { ascending: false }))
      .data?.map((r) => ({ value: r.booking_id,
        label: `#${r.booking_id} · ${r.pets?.name ?? "-"} · ห้อง ${r.rooms?.room_number ?? "-"} · ${shortRange(r.start_date, r.end_date)} · ${BK_STATUS[r.status] ?? r.status}` })) ?? [],
    vet_hospitals: async () => (await sb.from("vet_hospitals").select("hospital_id, hospital_name").order("hospital_id"))
      .data?.map((r) => ({ value: r.hospital_id, label: r.hospital_name })) ?? [],
    staffs: async () => (await sb.from("staffs").select("staff_id, users(full_name)").order("staff_id"))
      .data?.map((r) => ({ value: r.staff_id, label: `${r.staff_id} · ${r.users?.full_name ?? ""}` })) ?? [],
    products: async () => (await sb.from("products").select("product_id, name, price").order("product_id"))
      .data?.map((r) => ({ value: r.product_id, label: `${r.name} (${r.price}฿)`, price: r.price })) ?? [],
    orders: async () => (await sb.from("orders").select("order_id, order_date").order("order_id", { ascending: false }))
      .data?.map((r) => ({ value: r.order_id, label: `ใบสั่งซื้อ #${r.order_id}` })) ?? [],
  };

  let key = null, cfg = null, rows = [], lookups = {}, editing = null;

  const isCustomer = () => state.profile?.role === "customer";
  const perm = () => (isCustomer() ? cfg.cust : "full");
  const canAdd = () => perm() !== "none";
  const canEdit = () => perm() === "full";

  function init() {
    $("#crud-tabs").innerHTML = Object.entries(TABLES).map(([k, t]) => `<button type="button" data-k="${k}">${esc(t.label)}<small>${k}</small></button>`).join("");
    $$("#crud-tabs button").forEach((b) => b.addEventListener("click", () => select(b.dataset.k)));
    $("#crud-search").addEventListener("input", render);
    $("#crud-add").addEventListener("click", () => openForm(null));
    $("#modal-cancel").addEventListener("click", () => $("#modal").close());
    $("#modal-form").addEventListener("submit", onSubmit);
  }

  async function open() { await select(key || Object.keys(TABLES)[0]); }

  async function select(k) {
    key = k; cfg = TABLES[k]; $("#crud-search").value = "";
    $$("#crud-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.k === k));
    $("#crud-title").innerHTML = `${esc(cfg.label)} <code>${k}</code>`;
    $("#crud-table-wrap").innerHTML = '<div class="empty">กำลังโหลด...</div>';
    // โหลด lookup ของ FK ทั้งหมดที่ตารางนี้ใช้ (ใช้ทั้งแสดงชื่อและทำ dropdown)
    lookups = {};
    const need = [...new Set(cfg.fields.filter((f) => f.type === "fk").map((f) => f.lookup))];
    await Promise.all(need.map(async (n) => { lookups[n] = await LOOKUPS[n](); }));
    const { data, error } = await sb.from(k).select("*").order(cfg.pk, { ascending: false }).limit(500);
    if (error) { $("#crud-table-wrap").innerHTML = ""; return toast(errMsg(error), "error"); }
    rows = data;
    $("#crud-add").classList.toggle("hidden", !canAdd());
    render();
  }

  const lookupLabel = (name, v) => lookups[name]?.find((o) => o.value === v)?.label;

  function render() {
    const q = $("#crud-search").value.trim().toLowerCase();
    const shown = q ? rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q)) : rows;
    $("#crud-info").textContent = `แสดง ${shown.length} จาก ${rows.length} แถว`;
    $("#crud-table-wrap").innerHTML = tableHtml(shown, {
      cellFn: (col, r) => {
        const f = cfg.fields.find((x) => x.name === col);
        if (f?.type === "fk" && r[col] != null) return esc(lookupLabel(f.lookup, r[col]) ?? r[col]);
        return null;
      },
      actions: canEdit() ? (r) =>
        `<button class="btn small" data-edit="${r[cfg.pk]}">แก้ไข</button>` +
        `<button class="btn small danger" data-del="${r[cfg.pk]}">ลบ</button>` : null,
    });
    $$("[data-edit]", $("#crud-table-wrap")).forEach((b) => b.addEventListener("click", () => openForm(rows.find((r) => String(r[cfg.pk]) === b.dataset.edit))));
    $$("[data-del]", $("#crud-table-wrap")).forEach((b) => b.addEventListener("click", () => remove(b.dataset.del)));
  }

  // ---------- ฟอร์ม ----------
  const toLocalInput = (v) => {
    const d = v ? new Date(v) : new Date(), p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  function fieldHtml(f, row) {
    let val = row ? row[f.name] : (f.default ?? "");
    if (!row && f.name === "customer_id" && state.customerId) val = state.customerId;
    const attrs = `name="${f.name}" ${f.required ? "required" : ""}`;
    let input;
    switch (f.type) {
      case "select":
        input = `<select ${attrs}>${f.required ? "" : "<option value=''></option>"}${f.options.map((o) => `<option ${o === val ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`; break;
      case "fk":
        input = `<select ${attrs}><option value="">— เลือก —</option>${(lookups[f.lookup] || []).map((o) => `<option value="${o.value}" ${o.value === val ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select>`; break;
      case "bool":
        input = `<input type="checkbox" name="${f.name}" ${val ? "checked" : ""}>`; break;
      case "textarea":
        input = `<textarea ${attrs} rows="3">${esc(val)}</textarea>`; break;
      case "datetime":
        input = `<input type="datetime-local" ${attrs} value="${(row ? val : f.defaultNow) ? toLocalInput(row ? val : null) : ""}">`; break;
      case "date":
        input = `<input type="date" ${attrs} value="${esc(val)}">`; break;
      case "number":
        input = `<input type="number" ${attrs} step="${f.step || 1}" ${f.min != null ? `min="${f.min}"` : ""} ${f.max != null ? `max="${f.max}"` : ""} value="${esc(val)}">`; break;
      default:
        input = `<input type="text" ${attrs} ${f.max ? `maxlength="${f.max}"` : ""} value="${esc(val)}">`;
    }
    return `<label class="${f.required ? "req" : ""}">${esc(f.label)}${input}</label>`;
  }

  function openForm(row) {
    editing = row;
    $("#modal-title").textContent = (row ? "แก้ไข" : "เพิ่ม") + " · " + cfg.label;
    $("#modal-fields").innerHTML = cfg.fields.map((f) => fieldHtml(f, row)).join("");
    // เลือกสินค้า -> เติมราคาต่อหน่วยให้อัตโนมัติ
    if (key === "order_items") {
      const sel = $('[name="product_id"]', $("#modal-fields")), price = $('[name="unit_price"]', $("#modal-fields"));
      sel.addEventListener("change", () => {
        const p = lookups.products.find((o) => String(o.value) === sel.value);
        if (p) price.value = p.price;
      });
    }
    $("#modal").showModal();
  }

  function readForm() {
    const payload = {};
    for (const f of cfg.fields) {
      const el = $("#modal-form").elements[f.name];
      let v;
      if (f.type === "bool") v = el.checked;
      else if (f.type === "number" || f.type === "fk") v = el.value === "" ? null : Number(el.value);
      else if (f.type === "datetime") v = el.value ? new Date(el.value).toISOString() : null;
      else { v = el.value.trim(); if (v === "") v = null; }
      payload[f.name] = v;
    }
    return payload;
  }

  async function onSubmit(ev) {
    ev.preventDefault();
    const btn = $("#modal-save"); btn.disabled = true;
    try {
      const payload = readForm();
      let res;
      if (editing) res = await sb.from(key).update(payload).eq(cfg.pk, editing[cfg.pk]).select();
      else res = await sb.from(key).insert(payload).select();
      if (res.error) throw res.error;
      if (!res.data?.length) throw { message: "ไม่มีสิทธิ์แก้ไข หรือไม่พบข้อมูลแถวนี้" };
      if (key === "order_items") await recalcOrder(res.data[0].order_id, editing?.order_id);
      $("#modal").close();
      toast(editing ? "แก้ไขข้อมูลสำเร็จ" : "เพิ่มข้อมูลสำเร็จ", "success");
      await select(key);
    } catch (e) { toast(errMsg(e), "error", 7000); }
    finally { btn.disabled = false; }
  }

  async function remove(id) {
    if (!await confirmBox(`ลบแถว ${cfg.pk} = ${id} ออกจากตาราง ${cfg.label} ถ้ามีตารางอื่นอ้างอิงแถวนี้อยู่ ฐานข้อมูลจะไม่ยอมให้ลบ`, { title: "ลบแถวนี้?", ok: "ลบแถว" })) return;
    const row = rows.find((r) => String(r[cfg.pk]) === String(id));
    const { data, error } = await sb.from(key).delete().eq(cfg.pk, id).select();
    if (error) return toast(errMsg(error), "error", 7000);
    if (!data?.length) return toast("ไม่มีสิทธิ์ลบ หรือไม่พบข้อมูลแถวนี้", "error");
    if (key === "order_items") await recalcOrder(row?.order_id);
    toast("ลบข้อมูลสำเร็จ", "success");
    await select(key);
  }

  // รวมยอด orders.total_amount ใหม่จาก order_items (ทำให้ยอดรวมสอดคล้องกับรายการสินค้า)
  async function recalcOrder(...orderIds) {
    for (const oid of [...new Set(orderIds.filter(Boolean))]) {
      const { data } = await sb.from("order_items").select("quantity, unit_price").eq("order_id", oid);
      const total = (data || []).reduce((s, i) => s + i.quantity * Number(i.unit_price), 0);
      await sb.from("orders").update({ total_amount: total }).eq("order_id", oid); // customer ไม่มีสิทธิ์ update -> ไม่เป็นไร
    }
  }

  return { init, open };
})();
