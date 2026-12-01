// ===================== Dashboard (ข้อมูลจาก View) =====================
// หัวข้อหน้าและหัวข้อกราฟคำนวณจากข้อมูลจริง (บอก "ผลการวิเคราะห์" ไม่ใช่แค่ชื่อกราฟ)
const Dashboard = (() => {
  const charts = {};
  // สีแบบผังอาคาร: น้ำเงินหมึก = ซีรีส์หลัก, เหลืองอำพัน = ซีรีส์รอง, เทาฟ้า = ค่าอื่น ๆ, แดง = ฉุกเฉิน
  const C = { blue: "#1D3FD1", amber: "#E0A100", quiet: "#C3CADB", red: "#D92D20", ink: "#0E1A2B", grid: "#E6E9F1", mute: "#55617A" };
  if (window.Chart) {
    Chart.defaults.font.family = '"Anuphan", "Noto Sans Thai", sans-serif';
    Chart.defaults.font.size = 12.5;
    Chart.defaults.color = C.mute;
    Chart.defaults.maintainAspectRatio = false;
    Chart.defaults.plugins.legend.labels.boxWidth = 12;
    Chart.defaults.plugins.tooltip.backgroundColor = C.ink;
  }
  const money = (v) => `${THB(v)} บาท`;
  const monthLabel = (m, long) => new Date(String(m).slice(0, 10) + "T00:00:00").toLocaleDateString("th-TH", { month: long ? "long" : "short", year: long ? "numeric" : "2-digit" });
  const shortHosp = (n) => String(n).replace("โรงพยาบาลสัตว์", "รพ.").replace(/^คลินิกสัตว์(เลี้ยง|พิเศษ)?/, "คลินิก");
  const axis = (title) => ({ grid: { color: C.grid }, border: { color: C.ink }, ticks: { callback: (v) => (Math.abs(v) >= 1000 ? `${v / 1000}k` : v) }, title: { display: !!title, text: title } });

  function draw(id, config) {
    charts[id]?.destroy();
    charts[id] = new Chart($("#" + id), config);
  }
  // แท่งแนวนอน: ค่าสูงสุดสีน้ำเงิน ที่เหลือสีเทา
  function hbar(id, labels, values, unit) {
    draw(id, { type: "bar", data: { labels, datasets: [{ data: values, backgroundColor: values.map((_, i) => (i === 0 ? C.blue : C.quiet)), borderRadius: 4, borderSkipped: "start", barPercentage: .8 }] },
      options: { indexAxis: "y", plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${THB(c.raw)} ${unit}` } } },
        scales: { x: axis(), y: { grid: { display: false }, border: { color: C.ink } } } } });
  }

  async function load() {
    const q = (v) => sb.from(v).select("*").limit(1000);
    const [monthly, sales, rooms, hosp, low, stay] = await Promise.all([
      q("v_monthly_revenue").order("month"), q("v_product_sales"), q("v_room_type_performance"),
      q("v_vet_hospital_summary"), q("v_low_stock_products"),
      sb.from("v_booking_detail").select("pet_name, pet_type, customer_name, room_number, end_date").eq("status", "checked_in").order("room_number"),
    ]);
    const err = [monthly, sales, rooms, hosp, low, stay].find((r) => r.error);
    if (err) return toast(errMsg(err.error), "error");
    const M = monthly.data, sum = (a, k) => a.reduce((s, r) => s + Number(r[k] || 0), 0);

    // ----- หัวข้อ = ผลการวิเคราะห์หลัก -----
    const last = M[M.length - 1], prev = M[M.length - 2];
    if (last) {
      const ch = prev && Number(prev.total_revenue) > 0 ? (last.total_revenue - prev.total_revenue) / prev.total_revenue * 100 : null;
      $("#dash-title").textContent = `รายได้ ${monthLabel(last.month, true)} ${money(last.total_revenue)}` +
        (ch == null ? "" : ` ${ch >= 0 ? "สูงขึ้น" : "ลดลง"} ${Math.abs(ch).toFixed(1)}% จากเดือนก่อน`);
      const roomWins = M.filter((r) => Number(r.room_revenue) > Number(r.shop_revenue)).length;
      $("#dash-sub").textContent = `ห้องพักทำรายได้มากกว่าร้านค้า ${roomWins} จาก ${M.length} เดือน · ข้อมูลตั้งแต่ ${monthLabel(M[0].month, true)}`;
    }
    $("#dash-stamp").textContent = "โหลดเมื่อ " + fmtDateTime(new Date());

    // ----- KPI -----
    const total = sum(M, "total_revenue"), room = sum(M, "room_revenue"), shop = sum(M, "shop_revenue");
    const pct = (v) => (total ? Math.round(v / total * 100) : 0);
    const kpis = [
      ["รายได้รวม", `${THB(total)} ฿`, `${M.length} เดือน`],
      ["รายได้ห้องพัก", `${THB(room)} ฿`, `${pct(room)}% ของรายได้`],
      ["รายได้ร้านค้า", `${THB(shop)} ฿`, `${pct(shop)}% ของรายได้`],
      ["สัตว์ที่พักอยู่ตอนนี้", `${stay.data.length} ตัว`, "สถานะ checked_in"],
      ["สินค้าใกล้หมด", `${low.data.length} รายการ`, "สต็อกต่ำกว่า 10"],
      ["เคสฉุกเฉินที่ส่งรักษา", `${sum(hosp.data, "emergency_cases")} เคส`, `จาก ${sum(hosp.data, "total_cases")} เคส`],
    ];
    $("#kpis").innerHTML = kpis.map(([l, v, s]) => `<div class="card kpi"><span>${esc(l)}</span><b>${esc(v)}</b><i>${esc(s)}</i></div>`).join("");

    // ----- 1) รายได้รายเดือน (stacked bar) -----
    draw("ch-monthly", { type: "bar", data: { labels: M.map((r) => monthLabel(r.month)), datasets: [
      { label: "ห้องพัก", data: M.map((r) => Number(r.room_revenue)), backgroundColor: C.blue },
      { label: "ร้านค้า", data: M.map((r) => Number(r.shop_revenue)), backgroundColor: C.amber, borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: false, borderColor: "#fff", borderWidth: { top: 0, bottom: 2, left: 0, right: 0 } },
    ]}, options: { interaction: { mode: "index", intersect: false },
      plugins: { legend: { position: "top", align: "start" }, tooltip: { callbacks: { label: (c) => `${c.dataset.label} ${money(c.raw)}` } } },
      scales: { x: { stacked: true, grid: { display: false }, border: { color: C.ink } }, y: { ...axis("บาท"), stacked: true } } } });

    // ----- 2) ยอดขายแยกหมวดหมู่ (รวมฝั่ง client จาก v_product_sales) -----
    const cat = {};
    sales.data.forEach((r) => { const k = r.category || "ไม่ระบุ"; cat[k] = (cat[k] || 0) + Number(r.revenue); });
    const catRows = Object.entries(cat).sort((a, b) => b[1] - a[1]);
    if (catRows.length) $("#t-category").textContent = `${catRows[0][0]} ขายดีที่สุด`;
    hbar("ch-category", catRows.map((r) => r[0]), catRows.map((r) => r[1]), "บาท");

    // ----- 3) รายได้ตามประเภทห้อง -----
    const rr = [...rooms.data].sort((a, b) => b.revenue - a.revenue);
    if (rr.length) $("#t-room").textContent = `${rr[0].room_type} ทำรายได้สูงสุด`;
    hbar("ch-room", rr.map((r) => r.room_type), rr.map((r) => Number(r.revenue)), "บาท");

    // ----- 4) เคสส่งรักษาแยกโรงพยาบาล (ฉุกเฉิน + ทั่วไป ซ้อนกัน) -----
    const hh = [...hosp.data].sort((a, b) => b.total_cases - a.total_cases);
    if (hh.length) $("#t-hospital").textContent = `${shortHosp(hh[0].hospital_name)} รับเคสมากที่สุด`;
    draw("ch-hospital", { type: "bar", data: { labels: hh.map((r) => shortHosp(r.hospital_name)), datasets: [
      { label: "ฉุกเฉิน", data: hh.map((r) => r.emergency_cases), backgroundColor: C.red },
      { label: "ทั่วไป", data: hh.map((r) => r.total_cases - r.emergency_cases), backgroundColor: C.quiet, borderRadius: { topRight: 4, bottomRight: 4 }, borderSkipped: false },
    ]}, options: { indexAxis: "y", plugins: { legend: { position: "top", align: "start" } },
      scales: { x: { ...axis(), stacked: true }, y: { stacked: true, grid: { display: false }, border: { color: C.ink } } } } });

    // ----- รายการ: สัตว์ที่พักอยู่ + สินค้าใกล้หมด -----
    const fmtD = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("th-TH", { day: "numeric", month: "short" });
    $("#stay-list").innerHTML = stay.data.length ? stay.data.slice(0, 8).map((s) => `<div class="li">
      <span class="pa">${Art.pet(s.pet_type)}</span><span>${esc(s.pet_name)} · ห้อง ${esc(s.room_number)}<small>${esc(s.customer_name)}</small></span><span class="tag">ออก ${fmtD(s.end_date)}</span></div>`).join("") +
      (stay.data.length > 8 ? `<p class="small muted">และอีก ${stay.data.length - 8} ตัว ดูทั้งหมดในรายงาน v_booking_detail</p>` : "")
      : '<p class="small muted">ไม่มีสัตว์พักอยู่</p>';
    $("#low-list").innerHTML = low.data.length ? low.data.slice(0, 4).map((p) => `<div class="li two"><span>${esc(p.name)}<small>${esc(p.category ?? "")}</small></span><span class="qty">เหลือ ${p.stock_qty}</span></div>`).join("")
      : '<p class="small muted">สต็อกเพียงพอทุกรายการ</p>';
  }

  return { load };
})();
