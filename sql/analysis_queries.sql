-- =====================================================================
-- analysis_queries.sql | SQL สำหรับวิเคราะห์ข้อมูล (4 กลุ่ม x 4 คำสั่ง = 16 คำสั่ง)
-- รูปแบบแต่ละคำสั่ง: คำถามทางธุรกิจ -> SQL -> (นำผลไปแคปภาพ + เขียนการแปลความหมายในรายงาน)
-- =====================================================================

-- #####################################################################
-- กลุ่ม 1: SELECT JOIN TABLES
-- #####################################################################

-- Q1.1 [INNER JOIN 5 ตาราง]
-- คำถาม: ตอนนี้สัตว์เลี้ยงตัวใดพักอยู่ห้องไหน เจ้าของคือใคร และฝากถึงวันที่เท่าไร
SELECT  u.full_name AS owner, p.name AS pet, p.type, r.room_number, r.room_type, b.start_date, b.end_date
FROM    bookings b
INNER JOIN customers c ON c.customer_id = b.customer_id
INNER JOIN users     u ON u.user_id     = c.user_id
INNER JOIN pets      p ON p.pet_id      = b.pet_id
INNER JOIN rooms     r ON r.room_id     = b.room_id
WHERE   b.status = 'checked_in'
ORDER BY r.room_number;

-- Q1.2 [LEFT JOIN]
-- คำถาม: สินค้าใดบ้างที่ยังไม่เคยถูกขายเลย (เพื่อพิจารณาทำโปรโมชั่น/เลิกสต็อก)
SELECT  pr.product_id, pr.name, pr.category, pr.stock_qty
FROM    products pr
LEFT JOIN order_items oi ON oi.product_id = pr.product_id
WHERE   oi.item_id IS NULL
ORDER BY pr.category, pr.name;

-- Q1.3 [JOIN 4 ตาราง ข้ามระบบ: ห้องพัก -> โรงพยาบาล]
-- คำถาม: สัตว์ที่ถูกส่งตรวจรักษาตัวใดบ้าง ส่งไปโรงพยาบาลไหน ด้วยอาการอะไร และค่าใช้จ่ายเท่าไร
SELECT  p.name AS pet, p.type, h.hospital_name, m.diagnosis, m.is_emergency, m.treatment_cost, (m.record_date AT TIME ZONE 'Asia/Bangkok')::date AS record_date
FROM    medical_records m
JOIN    bookings b      ON b.booking_id  = m.booking_id
JOIN    pets p          ON p.pet_id      = b.pet_id
JOIN    vet_hospitals h ON h.hospital_id = m.hospital_id
ORDER BY m.record_date DESC;

-- Q1.4 [JOIN ข้ามระบบ ร้านค้า + ฝากเลี้ยง + Subquery]
-- คำถาม: ใบสั่งซื้อที่ลูกค้าซื้อ "ระหว่างฝากเลี้ยง" (order ผูก booking) ใบใดมียอดสูงกว่าค่าเฉลี่ยของใบสั่งซื้อทั้งหมด และซื้ออะไรบ้าง
SELECT  u.full_name AS customer, o.order_id, b.booking_id, o.total_amount,
        STRING_AGG(pr.name, ', ' ORDER BY pr.name) AS products
FROM    orders o
JOIN    bookings b      ON b.booking_id  = o.booking_id
JOIN    customers c     ON c.customer_id = o.customer_id
JOIN    users u         ON u.user_id     = c.user_id
JOIN    order_items oi  ON oi.order_id   = o.order_id
JOIN    products pr     ON pr.product_id = oi.product_id
WHERE   o.total_amount > (SELECT AVG(total_amount) FROM orders)
GROUP BY u.full_name, o.order_id, b.booking_id, o.total_amount
ORDER BY o.total_amount DESC;

-- #####################################################################
-- กลุ่ม 2: AGGREGATE FUNCTIONS
-- #####################################################################

-- Q2.1 [COUNT(*), COUNT(DISTINCT), SUM, AVG, MIN, MAX ครบทุกฟังก์ชัน]
-- คำถาม: ภาพรวมใบสั่งซื้อทั้งหมดของร้าน (จำนวนใบ, จำนวนลูกค้า, ยอดรวม, เฉลี่ย, ต่ำสุด, สูงสุด)
SELECT  COUNT(*)                    AS total_orders,
        COUNT(DISTINCT customer_id) AS distinct_customers,
        SUM(total_amount)           AS total_sales,
        ROUND(AVG(total_amount), 2) AS avg_order_value,
        MIN(total_amount)           AS min_order,
        MAX(total_amount)           AS max_order
FROM    orders;

-- Q2.2 [Aggregate + JOIN]
-- คำถาม: หมวดหมู่สินค้าใดสร้างยอดขายสูงสุด และขายได้กี่ชิ้น
SELECT  pr.category,
        SUM(oi.quantity)                  AS units_sold,
        SUM(oi.quantity * oi.unit_price)  AS revenue
FROM    order_items oi
JOIN    products pr ON pr.product_id = oi.product_id
GROUP BY pr.category
ORDER BY revenue DESC;

-- Q2.3 [Aggregate + CASE WHEN : นับแยกสถานะในแถวเดียว]
-- คำถาม: การจองห้องพักแต่ละสถานะมีกี่รายการ และอัตราการยกเลิกเป็นกี่เปอร์เซ็นต์
SELECT  COUNT(*)                                                  AS total_bookings,
        SUM(CASE WHEN status = 'pending'     THEN 1 ELSE 0 END)   AS pending,
        SUM(CASE WHEN status = 'confirmed'   THEN 1 ELSE 0 END)   AS confirmed,
        SUM(CASE WHEN status = 'checked_in'  THEN 1 ELSE 0 END)   AS checked_in,
        SUM(CASE WHEN status = 'checked_out' THEN 1 ELSE 0 END)   AS checked_out,
        SUM(CASE WHEN status = 'cancelled'   THEN 1 ELSE 0 END)   AS cancelled,
        ROUND(100.0 * SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) / COUNT(*), 1) AS cancel_rate_pct
FROM    bookings;

-- Q2.4 [Aggregate + CASE WHEN + JOIN]
-- คำถาม: ค่ารักษาพยาบาลแยกตามประเภทสัตว์ เป็นเคสฉุกเฉินกี่เคส/เคสทั่วไปกี่เคส และค่าใช้จ่ายรวม
SELECT  p.type,
        COUNT(*)                                              AS cases,
        SUM(CASE WHEN m.is_emergency THEN 1 ELSE 0 END)       AS emergency_cases,
        SUM(CASE WHEN NOT m.is_emergency THEN 1 ELSE 0 END)   AS normal_cases,
        SUM(m.treatment_cost)                                 AS total_cost
FROM    medical_records m
JOIN    bookings b ON b.booking_id = m.booking_id
JOIN    pets p     ON p.pet_id     = b.pet_id
GROUP BY p.type
ORDER BY total_cost DESC;

-- #####################################################################
-- กลุ่ม 3: GROUPING FUNCTIONS
-- #####################################################################

-- Q3.1 [GROUP BY > 1 คอลัมน์ + HAVING]
-- คำถาม: ประเภทห้อง x สถานะการจอง ที่มีมากกว่า 1 รายการ และมีรายได้รวมเท่าไร
SELECT  r.room_type, b.status, COUNT(*) AS bookings,
        SUM(GREATEST(b.end_date - b.start_date, 1) * r.price_per_night) AS revenue
FROM    bookings b
JOIN    rooms r ON r.room_id = b.room_id
GROUP BY r.room_type, b.status
HAVING  COUNT(*) > 1
ORDER BY r.room_type, revenue DESC;

-- Q3.2 [ROLLUP : พร้อมยอดรวมย่อยและยอดรวมทั้งหมด]
-- คำถาม: รายได้ห้องพักแยกตามประเภทห้อง และเดือนที่เริ่มฝาก พร้อมยอดรวมย่อยรายประเภทห้อง และรวมทั้งหมด
--        (NULL ในคอลัมน์ month = แถวรวมย่อยของประเภทห้อง, NULL ทั้งสองคอลัมน์ = รวมทั้งหมด)
SELECT  r.room_type,
        TO_CHAR(DATE_TRUNC('month', b.start_date), 'YYYY-MM') AS start_month,
        COUNT(*) AS bookings,
        SUM(GREATEST(b.end_date - b.start_date, 1) * r.price_per_night) AS revenue
FROM    bookings b
JOIN    rooms r ON r.room_id = b.room_id
WHERE   b.status <> 'cancelled'
GROUP BY ROLLUP (r.room_type, TO_CHAR(DATE_TRUNC('month', b.start_date), 'YYYY-MM'))
ORDER BY r.room_type NULLS LAST, start_month NULLS LAST;

-- Q3.3 [GROUP BY + HAVING + JOIN]
-- คำถาม: ลูกค้าคนใดฝากเลี้ยงตั้งแต่ 2 ครั้งขึ้นไป (ลูกค้าประจำ) และรวมกี่คืน
SELECT  u.full_name AS customer, COUNT(*) AS bookings,
        SUM(GREATEST(b.end_date - b.start_date, 1)) AS total_nights
FROM    bookings b
JOIN    customers c ON c.customer_id = b.customer_id
JOIN    users u     ON u.user_id     = c.user_id
WHERE   b.status <> 'cancelled'
GROUP BY u.full_name
HAVING  COUNT(*) >= 2
ORDER BY bookings DESC, total_nights DESC;

-- Q3.4 [Window: RANK() OVER และ SUM() OVER (... ORDER BY ...)]
-- คำถาม: สินค้าขายดีอันดับ 1-3 ของแต่ละหมวดคืออะไร และยอดสะสมของหมวดเป็นเท่าไร
SELECT * FROM (
    SELECT  category, name, revenue,
            RANK() OVER (PARTITION BY category ORDER BY revenue DESC)           AS rank_in_category,
            SUM(revenue) OVER (PARTITION BY category ORDER BY revenue DESC)     AS running_revenue
    FROM    v_product_sales
) t
WHERE   rank_in_category <= 3
ORDER BY category, rank_in_category;

-- #####################################################################
-- กลุ่ม 4: STATISTICAL AND MATHEMATICAL FUNCTIONS
-- #####################################################################

-- Q4.1 [STDDEV, VARIANCE, ROUND]
-- คำถาม: ยอดสั่งซื้อต่อใบกระจายตัวมากแค่ไหน (ค่าเฉลี่ย, ส่วนเบี่ยงเบนมาตรฐาน, ความแปรปรวน, สัมประสิทธิ์การแปรผัน)
SELECT  ROUND(AVG(total_amount), 2)                         AS mean_order,
        ROUND(STDDEV(total_amount), 2)                      AS stddev_order,
        ROUND(VARIANCE(total_amount), 2)                    AS variance_order,
        ROUND(100 * STDDEV(total_amount) / AVG(total_amount), 1) AS cv_pct
FROM    orders;

-- Q4.2 [PERCENTILE_CONT (มัธยฐาน) + MODE() WITHIN GROUP]
-- คำถาม: มัธยฐานค่ารักษาต่อเคสเป็นเท่าไร (เทียบกับค่าเฉลี่ย) และสัตว์ประเภทใดถูกส่งตรวจบ่อยที่สุด
SELECT  ROUND(AVG(m.treatment_cost), 2)                                           AS mean_cost,
        PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY m.treatment_cost)             AS median_cost,
        ROUND(PERCENTILE_CONT(0.9) WITHIN GROUP (ORDER BY m.treatment_cost)::numeric, 2) AS p90_cost,
        MODE() WITHIN GROUP (ORDER BY p.type)                                     AS most_common_pet_type
FROM    medical_records m
JOIN    bookings b ON b.booking_id = m.booking_id
JOIN    pets p     ON p.pet_id     = b.pet_id;

-- Q4.3 [CORR]
-- คำถาม: อายุสัตว์เลี้ยงมีความสัมพันธ์กับค่ารักษาหรือไม่ (ใกล้ +1 = อายุมาก ค่ารักษาสูง, ใกล้ 0 = ไม่สัมพันธ์)
--        และจำนวนคืนที่ฝากสัมพันธ์กับยอดซื้อของร้านหรือไม่
SELECT  ROUND(CORR(p.age, m.treatment_cost)::numeric, 3) AS corr_age_vs_treatment_cost,
        COUNT(*)                                          AS n_cases
FROM    medical_records m
JOIN    bookings b ON b.booking_id = m.booking_id
JOIN    pets p     ON p.pet_id     = b.pet_id;

SELECT  ROUND(CORR(GREATEST(b.end_date - b.start_date, 1), o.total_amount)::numeric, 3) AS corr_nights_vs_shop_spend,
        COUNT(*) AS n_orders
FROM    orders o
JOIN    bookings b ON b.booking_id = o.booking_id;

-- Q4.4 [LAG + อัตราการเปลี่ยนแปลง % เทียบเดือนก่อน]
-- คำถาม: รายได้รวม (ห้องพัก + ร้านค้า) แต่ละเดือนเติบโต/ลดลงกี่เปอร์เซ็นต์เทียบเดือนก่อนหน้า
-- หมายเหตุ: ตัดเดือนที่ยังมาไม่ถึง (ธ.ค. มีแต่การจองล่วงหน้า ยังไม่มียอดขายร้านค้า) เพื่อไม่ให้ตัวเลขบิดเบือน
SELECT  month, total_revenue,
        LAG(total_revenue) OVER (ORDER BY month)                                    AS prev_month_revenue,
        ROUND(100.0 * (total_revenue - LAG(total_revenue) OVER (ORDER BY month))
              / NULLIF(LAG(total_revenue) OVER (ORDER BY month), 0), 1)             AS growth_pct
FROM    v_monthly_revenue
WHERE   month <= DATE '2026-11-01'
ORDER BY month;
