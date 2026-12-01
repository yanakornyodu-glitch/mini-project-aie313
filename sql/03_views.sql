-- =====================================================================
-- 03_views.sql | Views สำหรับรายงาน, Dashboard และระบบ Chat (8 Views)
-- รันหลัง 01_schema.sql และ 02_seed.sql
--
-- หมายเหตุ:
--  * WITH (security_invoker = true) ทำให้ View ใช้สิทธิ์/RLS ของผู้เรียก
--    (ถ้าไม่ใส่ View จะรันด้วยสิทธิ์เจ้าของตาราง = ข้าม RLS ซึ่งไม่ปลอดภัยบน Supabase)
--  * "จำนวนคืน" = end_date - start_date (ขั้นต่ำ 1 คืน)
--  * รายได้ห้องพัก/ตัวเลขรายได้ ไม่นับ booking ที่ status = 'cancelled'
--  * การตัดเดือน/วันจาก TIMESTAMPTZ ใช้เวลาไทยเสมอ (AT TIME ZONE 'Asia/Bangkok')
-- =====================================================================

-- 1) v_booking_detail : รายละเอียดการจอง (JOIN 5 ตาราง)
CREATE OR REPLACE VIEW v_booking_detail WITH (security_invoker = true) AS
SELECT  b.booking_id,
        u.full_name                                   AS customer_name,
        p.name                                        AS pet_name,
        p.type                                        AS pet_type,
        r.room_number,
        r.room_type,
        b.start_date,
        b.end_date,
        GREATEST(b.end_date - b.start_date, 1)        AS nights,
        r.price_per_night,
        GREATEST(b.end_date - b.start_date, 1) * r.price_per_night AS room_cost,
        b.status
FROM    bookings  b
JOIN    customers c ON c.customer_id = b.customer_id
JOIN    users     u ON u.user_id     = c.user_id
JOIN    pets      p ON p.pet_id      = b.pet_id
JOIN    rooms     r ON r.room_id     = b.room_id;

-- 2) v_room_type_performance : ผลการใช้ห้องแยกตามประเภทห้อง
CREATE OR REPLACE VIEW v_room_type_performance WITH (security_invoker = true) AS
SELECT  r.room_type,
        COUNT(DISTINCT r.room_id)                                   AS total_rooms,
        COUNT(b.booking_id)                                         AS total_bookings,
        -- FILTER: ห้องที่ไม่มีการจอง (b เป็น NULL จาก LEFT JOIN) ต้องไม่ถูกนับ เพราะ GREATEST(NULL, 1) = 1
        COALESCE(SUM(GREATEST(b.end_date - b.start_date, 1)) FILTER (WHERE b.booking_id IS NOT NULL), 0) AS total_nights,
        COALESCE(SUM(GREATEST(b.end_date - b.start_date, 1) * r.price_per_night) FILTER (WHERE b.booking_id IS NOT NULL), 0) AS revenue
FROM    rooms r
LEFT JOIN bookings b ON b.room_id = r.room_id AND b.status <> 'cancelled'
GROUP BY r.room_type;

-- 3) v_product_sales : ยอดขายสินค้าแต่ละรายการ (รวมสินค้าที่ยังไม่เคยขาย)
CREATE OR REPLACE VIEW v_product_sales WITH (security_invoker = true) AS
SELECT  pr.product_id,
        pr.name,
        pr.category,
        pr.price,
        pr.stock_qty,
        COALESCE(SUM(oi.quantity), 0)                    AS qty_sold,
        COALESCE(SUM(oi.quantity * oi.unit_price), 0)    AS revenue
FROM    products pr
LEFT JOIN order_items oi ON oi.product_id = pr.product_id
GROUP BY pr.product_id, pr.name, pr.category, pr.price, pr.stock_qty;

-- 4) v_low_stock_products : สินค้าใกล้หมด (stock < 10) เรียงจากน้อยไปมาก
CREATE OR REPLACE VIEW v_low_stock_products WITH (security_invoker = true) AS
SELECT  product_id, name, category, price, stock_qty
FROM    products
WHERE   stock_qty < 10
ORDER BY stock_qty, name;

-- 5) v_customer_spending : ยอดใช้จ่ายรวมของลูกค้า (ห้องพัก + ร้านค้า + ค่ารักษา)
--    แยก subquery ก่อน JOIN เพื่อกันตัวเลขซ้ำซ้อน (fan-out) จากการ JOIN หลายตารางพร้อมกัน
CREATE OR REPLACE VIEW v_customer_spending WITH (security_invoker = true) AS
SELECT  c.customer_id,
        u.full_name                                  AS customer_name,
        COALESCE(bk.room_spent, 0)                   AS room_spent,
        COALESCE(sh.shop_spent, 0)                   AS shop_spent,
        COALESCE(md.medical_spent, 0)                AS medical_spent,
        COALESCE(bk.room_spent, 0) + COALESCE(sh.shop_spent, 0) + COALESCE(md.medical_spent, 0) AS total_spent
FROM    customers c
JOIN    users u ON u.user_id = c.user_id
LEFT JOIN (SELECT b.customer_id,
                  SUM(GREATEST(b.end_date - b.start_date, 1) * r.price_per_night) AS room_spent
           FROM bookings b JOIN rooms r ON r.room_id = b.room_id
           WHERE b.status <> 'cancelled'
           GROUP BY b.customer_id) bk ON bk.customer_id = c.customer_id
LEFT JOIN (SELECT customer_id, SUM(total_amount) AS shop_spent
           FROM orders GROUP BY customer_id) sh ON sh.customer_id = c.customer_id
LEFT JOIN (SELECT b.customer_id, SUM(m.treatment_cost) AS medical_spent
           FROM medical_records m JOIN bookings b ON b.booking_id = m.booking_id
           GROUP BY b.customer_id) md ON md.customer_id = c.customer_id;

-- 6) v_monthly_revenue : รายได้รายเดือน แยก ห้องพัก vs ร้านค้า (นับห้องตามเดือนที่เริ่มฝาก)
CREATE OR REPLACE VIEW v_monthly_revenue WITH (security_invoker = true) AS
WITH room_m AS (
    SELECT date_trunc('month', b.start_date)::date AS month,
           SUM(GREATEST(b.end_date - b.start_date, 1) * r.price_per_night) AS room_revenue
    FROM bookings b JOIN rooms r ON r.room_id = b.room_id
    WHERE b.status <> 'cancelled'
    GROUP BY 1),
shop_m AS (
    SELECT date_trunc('month', order_date AT TIME ZONE 'Asia/Bangkok')::date AS month,   -- ตัดเดือนตามเวลาไทย ไม่ขึ้นกับ timezone ของ session
           SUM(total_amount) AS shop_revenue
    FROM orders GROUP BY 1)
SELECT  COALESCE(rm.month, sm.month)                    AS month,
        COALESCE(rm.room_revenue, 0)                    AS room_revenue,
        COALESCE(sm.shop_revenue, 0)                    AS shop_revenue,
        COALESCE(rm.room_revenue, 0) + COALESCE(sm.shop_revenue, 0) AS total_revenue
FROM    room_m rm
FULL JOIN shop_m sm ON sm.month = rm.month
ORDER BY 1;

-- 7) v_vet_hospital_summary : สรุปการส่งตรวจรักษาของโรงพยาบาลสัตว์ Partner แต่ละแห่ง
CREATE OR REPLACE VIEW v_vet_hospital_summary WITH (security_invoker = true) AS
SELECT  h.hospital_id,
        h.hospital_name,
        COUNT(m.record_id)                                   AS total_cases,
        COUNT(m.record_id) FILTER (WHERE m.is_emergency)     AS emergency_cases,
        COALESCE(SUM(m.treatment_cost), 0)                   AS total_cost,
        ROUND(COALESCE(AVG(m.treatment_cost), 0), 2)         AS avg_cost
FROM    vet_hospitals h
LEFT JOIN medical_records m ON m.hospital_id = h.hospital_id
GROUP BY h.hospital_id, h.hospital_name;

-- 8) v_medical_case_detail : รายละเอียดเคสรักษา เชื่อม ลูกค้า-สัตว์-ห้อง-โรงพยาบาล (JOIN 6 ตาราง)
CREATE OR REPLACE VIEW v_medical_case_detail WITH (security_invoker = true) AS
SELECT  m.record_id,
        m.record_date,
        u.full_name       AS customer_name,
        p.name            AS pet_name,
        p.type            AS pet_type,
        p.age             AS pet_age,
        r.room_number,
        h.hospital_name,
        m.doctor_name,
        m.diagnosis,
        m.is_emergency,
        m.treatment_cost
FROM    medical_records m
JOIN    bookings  b ON b.booking_id  = m.booking_id
JOIN    customers c ON c.customer_id = b.customer_id
JOIN    users     u ON u.user_id     = c.user_id
JOIN    pets      p ON p.pet_id      = b.pet_id
JOIN    rooms     r ON r.room_id     = b.room_id
JOIN    vet_hospitals h ON h.hospital_id = m.hospital_id;
