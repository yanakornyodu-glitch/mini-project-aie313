// ===================== Dashboard (ข้อมูลจาก View) =====================
const Dashboard = (() => {
  const charts = {};
  const COLORS = ["#0f766e", "#f59e0b", "#6366f1", "#ef4444", "#10b981", "#8b5cf6", "#0ea5e9", "#ec4899"];

  function draw(id, config) {
    charts[id]?.destroy();
    charts[id] = new Chart($("#" + id), config);
  }

  async function load() {
    const q = (v) => sb.from(v).select("*").limit(1000);
    const [monthly, sales, rooms, hosp, low, bookings] = await Promise.all([
      q("v_monthly_revenue").order("month"), q("v_product_sales"), q("v_room_type_performance"),
      q("v_vet_hospital_summary"), q("v_low_stock_products"), q("v_booking_detail"),
    ]);
    const err = [monthly, sales, rooms, hosp, low, bookings].find((r) => r.error);
    if (err) return toast(errMsg(err.error), "error");

    // ----- KPI -----
    const sum = (a, k) => a.reduce((s, r) => s + Number(r[k] || 0), 0);
    const kpis = [
      ["รายได้รวม (บาท)", THB(sum(monthly.data, "total_revenue"))],
      ["รายได้ห้องพัก", THB(sum(monthly.data, "room_revenue"))],
      ["รายได้ร้านค้า", THB(sum(monthly.data, "shop_revenue"))],
      ["สัตว์ที่พักอยู่ตอนนี้", bookings.data.filter((b) => b.status === "checked_in").length],
      ["สินค้าใกล้หมด (รายการ)", low.data.length],
      ["เคสฉุกเฉินที่ส่งรักษา", sum(hosp.data, "emergency_cases")],
    ];
    $("#kpis").innerHTML = kpis.map(([l, v]) => `<div class="kpi"><div class="v">${esc(v)}</div><div class="l">${esc(l)}</div></div>`).join("");

    // ----- 1) รายได้รายเดือน (stacked bar) -----
    const labels = monthly.data.map((r) => String(r.month).slice(0, 7));
    draw("ch-monthly", { type: "bar", data: { labels, datasets: [
      { label: "ห้องพัก", data: monthly.data.map((r) => Number(r.room_revenue)), backgroundColor: COLORS[0] },
      { label: "ร้านค้า", data: monthly.data.map((r) => Number(r.shop_revenue)), backgroundColor: COLORS[1] },
    ]}, options: { scales: { x: { stacked: true }, y: { stacked: true, title: { display: true, text: "บาท" } } } } });

    // ----- 2) ยอดขายแยกหมวดหมู่ (รวมฝั่ง client จาก v_product_sales) -----
    const cat = {};
    sales.data.forEach((r) => { cat[r.category || "ไม่ระบุ"] = (cat[r.category || "ไม่ระบุ"] || 0) + Number(r.revenue); });
    const catRows = Object.entries(cat).sort((a, b) => b[1] - a[1]);
    draw("ch-category", { type: "doughnut", data: { labels: catRows.map((r) => r[0]),
      datasets: [{ data: catRows.map((r) => r[1]), backgroundColor: COLORS }] } });

    // ----- 3) รายได้ตามประเภทห้อง -----
    draw("ch-room", { type: "bar", data: { labels: rooms.data.map((r) => r.room_type),
      datasets: [{ label: "รายได้ (บาท)", data: rooms.data.map((r) => Number(r.revenue)), backgroundColor: COLORS[2] }] },
      options: { indexAxis: "y" } });

    // ----- 4) เคสส่งรักษาแยกโรงพยาบาล -----
    draw("ch-hospital", { type: "bar", data: { labels: hosp.data.map((r) => r.hospital_name),
      datasets: [
        { label: "เคสทั้งหมด", data: hosp.data.map((r) => r.total_cases), backgroundColor: COLORS[6] },
        { label: "เคสฉุกเฉิน", data: hosp.data.map((r) => r.emergency_cases), backgroundColor: COLORS[3] },
      ]}, options: { indexAxis: "y" } });
  }

  return { load };
})();
