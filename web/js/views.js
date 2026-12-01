// ===================== หน้าแสดงผลจาก View =====================
const Views = (() => {
  // [คำอธิบาย, เทคนิค SQL ที่ใช้]
  const LIST = {
    v_booking_detail:        ["รายละเอียดการจอง: ลูกค้า สัตว์เลี้ยง ห้อง จำนวนคืน และค่าห้อง", "JOIN 5 ตาราง"],
    v_room_type_performance: ["ผลการใช้ห้องแยกตามประเภทห้อง: จำนวนห้อง การจอง จำนวนคืน และรายได้", "LEFT JOIN + GROUP BY"],
    v_product_sales:         ["ยอดขายสินค้าแต่ละรายการ (รวมสินค้าที่ยังไม่เคยขาย)", "LEFT JOIN + SUM"],
    v_low_stock_products:    ["สินค้าใกล้หมด (สต็อกน้อยกว่า 10)", "WHERE + ORDER BY"],
    v_customer_spending:     ["ยอดใช้จ่ายรวมของลูกค้า: ค่าห้อง + ค่าสินค้า + ค่ารักษา", "Subquery + LEFT JOIN"],
    v_monthly_revenue:       ["รายได้รายเดือน แยกห้องพักกับร้านค้า (ตัดเดือนตามเวลาไทย)", "CTE + FULL JOIN"],
    v_vet_hospital_summary:  ["สรุปการส่งตรวจรักษาของโรงพยาบาล Partner แต่ละแห่ง", "COUNT FILTER + AVG"],
    v_medical_case_detail:   ["รายละเอียดเคสรักษา เชื่อมลูกค้า-สัตว์-ห้อง-โรงพยาบาล", "JOIN 6 ตาราง"],
  };
  let current = null, rows = [];

  function init() {
    $("#view-list").innerHTML = Object.entries(LIST).map(([v, [d]]) => `<button type="button" data-v="${v}"><b>${v}</b><span>${esc(d)}</span></button>`).join("");
    $$("#view-list button").forEach((b) => b.addEventListener("click", () => load(b.dataset.v)));
    $("#view-csv").addEventListener("click", () => rows.length && download(`${current}.csv`, toCsv(rows)));
  }

  async function load(name) {
    current = name || current || Object.keys(LIST)[0];
    $$("#view-list button").forEach((b) => b.classList.toggle("on", b.dataset.v === current));
    $("#view-name").textContent = current;
    $("#view-desc").textContent = `${LIST[current][0]} · ${LIST[current][1]}`;
    $("#view-info").textContent = "";
    $("#view-table-wrap").innerHTML = '<div class="empty">กำลังโหลด...</div>';
    const { data, error } = await sb.from(current).select("*").limit(500);
    if (error) { $("#view-table-wrap").innerHTML = ""; return toast(errMsg(error), "error"); }
    rows = data;
    $("#view-info").textContent = `${rows.length} แถว`;
    $("#view-table-wrap").innerHTML = tableHtml(rows);
  }

  return { init, load };
})();
