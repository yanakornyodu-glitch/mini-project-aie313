-- =====================================================================
-- 04_chat_functions.sql | ฟังก์ชัน (RPC) 2 กลุ่ม: (ก) Tool ของระบบ Chat/LLM  (ข) ระบบจองห้องออนไลน์ของลูกค้า
-- รันหลัง 03_views.sql
--
-- หลักความปลอดภัย:
--  * ทุกฟังก์ชันอ่านอย่างเดียว (SELECT) และจำกัดจำนวนแถว
--  * SECURITY INVOKER (ค่าเริ่มต้น) = ทำงานด้วยสิทธิ์ของผู้ใช้ที่ล็อกอิน -> RLS ยังคุมอยู่
--  * ให้สิทธิ์ EXECUTE เฉพาะ role authenticated
-- =====================================================================

-- Tool 1: ค้นหาสินค้าตามคำค้น/ช่วงราคา
CREATE OR REPLACE FUNCTION public.search_products(
    p_keyword   TEXT    DEFAULT NULL,
    p_min_price NUMERIC DEFAULT NULL,
    p_max_price NUMERIC DEFAULT NULL
)
RETURNS TABLE (product_id INT, name TEXT, category TEXT, price NUMERIC, stock_qty INT)
LANGUAGE sql STABLE
SET search_path = public
AS $$
    SELECT pr.product_id, pr.name::TEXT, pr.category::TEXT, pr.price, pr.stock_qty
    FROM   products pr
    WHERE  (p_keyword   IS NULL OR pr.name ILIKE '%' || p_keyword || '%'
                                OR pr.category ILIKE '%' || p_keyword || '%')
      AND  (p_min_price IS NULL OR pr.price >= p_min_price)
      AND  (p_max_price IS NULL OR pr.price <= p_max_price)
    ORDER BY pr.price DESC, pr.name
    LIMIT 50;
$$;

-- Tool 2: ยอดขายสินค้ารวมแยกตามหมวดหมู่
CREATE OR REPLACE FUNCTION public.sales_by_category()
RETURNS TABLE (category TEXT, units_sold BIGINT, revenue NUMERIC)
LANGUAGE sql STABLE
SET search_path = public
AS $$
    SELECT v.category::TEXT, SUM(v.qty_sold)::BIGINT, SUM(v.revenue)
    FROM   v_product_sales v
    GROUP BY v.category
    ORDER BY SUM(v.revenue) DESC;
$$;

-- Tool 3: ลูกค้าที่ใช้จ่ายรวมสูงสุด (ห้องพัก + ร้านค้า + ค่ารักษา)
CREATE OR REPLACE FUNCTION public.top_customers(p_limit INT DEFAULT 5)
RETURNS TABLE (customer_name TEXT, room_spent NUMERIC, shop_spent NUMERIC,
               medical_spent NUMERIC, total_spent NUMERIC)
LANGUAGE sql STABLE
SET search_path = public
AS $$
    SELECT v.customer_name::TEXT, v.room_spent, v.shop_spent, v.medical_spent, v.total_spent
    FROM   v_customer_spending v
    ORDER BY v.total_spent DESC
    LIMIT  LEAST(GREATEST(COALESCE(p_limit, 5), 1), 50);
$$;

REVOKE ALL ON FUNCTION public.search_products(TEXT, NUMERIC, NUMERIC) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.sales_by_category()                     FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.top_customers(INT)                      FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_products(TEXT, NUMERIC, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sales_by_category()                     TO authenticated;
GRANT EXECUTE ON FUNCTION public.top_customers(INT)                      TO authenticated;


-- =====================================================================
-- (ข) ระบบจองห้องออนไลน์สำหรับลูกค้า (หน้า index.html)
--   rooms_availability(เริ่ม, สิ้นสุด) : ดูว่าห้องไหนว่างในช่วงวันที่เลือก (คืนเฉพาะ ว่าง/ไม่ว่าง ไม่เปิดเผยข้อมูลผู้จอง)
--   book_room(...)          : ลูกค้าจองห้องเอง ตรวจเงื่อนไขทั้งหมดฝั่งฐานข้อมูล (สถานะเริ่มต้น pending รอพนักงานยืนยัน)
--   cancel_my_booking(...)  : ลูกค้ายกเลิกการจองของตัวเอง (เฉพาะที่ยังไม่เช็กอิน)
--   ฟังก์ชันกลุ่มนี้เป็น SECURITY DEFINER เพราะลูกค้าไม่มีสิทธิ์ INSERT/UPDATE ตาราง bookings ตรงๆ (RLS)
--   วันที่ "วันนี้" คิดตามเวลาไทย (Asia/Bangkok)
-- =====================================================================
-- ---------------------------------------------------------------------
-- ตรวจห้องว่างตามช่วงวันที่ (นับช่วงแบบรวมวันสุดท้าย เหมือน EXCLUDE constraint ในตาราง bookings)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rooms_availability(p_start DATE DEFAULT NULL, p_end DATE DEFAULT NULL)
RETURNS TABLE (
    room_id INT, room_number TEXT, room_type TEXT, pet_group TEXT, price_per_night NUMERIC,
    room_status TEXT,      -- สถานะห้อง ณ ปัจจุบัน: available | occupied | maintenance
    is_available BOOLEAN,  -- ว่างตลอดช่วงวันที่ที่เลือกหรือไม่
    reason TEXT            -- ถ้าไม่ว่าง: booked | maintenance
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_today DATE := (now() AT TIME ZONE 'Asia/Bangkok')::DATE;
    v_s DATE := COALESCE(p_start, (now() AT TIME ZONE 'Asia/Bangkok')::DATE);
    v_e DATE;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ' USING ERRCODE = '42501';
    END IF;
    v_e := COALESCE(p_end, v_s);
    IF v_e < v_s THEN
        RAISE EXCEPTION 'วันที่ออกต้องไม่ก่อนวันที่เข้าพัก' USING ERRCODE = '22023';
    END IF;

    RETURN QUERY
    SELECT r.room_id, r.room_number::TEXT, r.room_type::TEXT, r.pet_group::TEXT, r.price_per_night, r.status::TEXT,
           (r.status <> 'maintenance' AND NOT x.booked),
           CASE WHEN r.status = 'maintenance' THEN 'maintenance' WHEN x.booked THEN 'booked' ELSE NULL END
    FROM rooms r
    CROSS JOIN LATERAL (
        SELECT EXISTS (
            SELECT 1 FROM bookings b
            WHERE b.room_id = r.room_id AND b.status <> 'cancelled'
              AND daterange(b.start_date, b.end_date, '[]') && daterange(v_s, v_e, '[]')
        ) AS booked
    ) x
    ORDER BY r.room_id;
END;
$$;

-- ---------------------------------------------------------------------
-- ลูกค้าจองห้อง  -> คืนค่า booking_id
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.book_room(p_pet_id INT, p_room_id INT, p_start DATE, p_end DATE)
RETURNS INT
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_today DATE := (now() AT TIME ZONE 'Asia/Bangkok')::DATE;
    v_cust  INT  := public.current_customer_id();
    v_pet   pets%ROWTYPE;
    v_room  rooms%ROWTYPE;
    v_id    INT;
BEGIN
    IF v_cust IS NULL THEN
        RAISE EXCEPTION 'ต้องเข้าสู่ระบบด้วยบัญชีลูกค้าจึงจะจองห้องได้' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_pet FROM pets WHERE pet_id = p_pet_id AND customer_id = v_cust;
    IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบสัตว์เลี้ยงตัวนี้ในบัญชีของคุณ' USING ERRCODE = 'P0002'; END IF;

    SELECT * INTO v_room FROM rooms WHERE room_id = p_room_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบห้องที่เลือก' USING ERRCODE = 'P0002'; END IF;

    IF p_start IS NULL OR p_end IS NULL OR p_end < p_start THEN
        RAISE EXCEPTION 'วันที่ไม่ถูกต้อง: วันที่ออกต้องไม่ก่อนวันที่เข้าพัก' USING ERRCODE = '22023';
    END IF;
    IF p_start < v_today THEN
        RAISE EXCEPTION 'ไม่สามารถจองย้อนหลังได้ กรุณาเลือกวันที่เข้าพักตั้งแต่วันนี้เป็นต้นไป' USING ERRCODE = '22023';
    END IF;
    IF p_end - p_start > 60 THEN
        RAISE EXCEPTION 'ฝากได้สูงสุด 60 คืนต่อการจอง' USING ERRCODE = '22023';
    END IF;
    IF v_room.status = 'maintenance' THEN
        RAISE EXCEPTION 'ห้องนี้ปิดปรับปรุงอยู่ กรุณาเลือกห้องอื่น' USING ERRCODE = 'P0001';
    END IF;
    IF public.pet_group_of(v_pet.type) <> v_room.pet_group THEN
        RAISE EXCEPTION 'ห้องนี้ไม่เหมาะกับสัตว์เลี้ยงประเภทนี้ กรุณาเลือกห้องที่ตรงกับประเภทสัตว์' USING ERRCODE = 'P0001';
    END IF;
    IF (SELECT count(*) FROM bookings WHERE customer_id = v_cust AND status = 'pending') >= 5 THEN
        RAISE EXCEPTION 'มีการจองที่รอยืนยันครบ 5 รายการแล้ว กรุณารอพนักงานยืนยัน หรือยกเลิกบางรายการก่อน' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (SELECT 1 FROM bookings b
               WHERE b.pet_id = p_pet_id AND b.status <> 'cancelled'
                 AND daterange(b.start_date, b.end_date, '[]') && daterange(p_start, p_end, '[]')) THEN
        RAISE EXCEPTION 'สัตว์เลี้ยงตัวนี้มีการจองซ้อนกับช่วงวันที่เลือกอยู่แล้ว' USING ERRCODE = 'P0001';
    END IF;

    -- ถ้าห้องถูกจองทับช่วงวันที่ในวินาทีเดียวกัน EXCLUDE constraint จะปฏิเสธ (รหัส 23P01) ไม่มีทางจองซ้อน
    INSERT INTO bookings (customer_id, pet_id, room_id, start_date, end_date, status)
    VALUES (v_cust, p_pet_id, p_room_id, p_start, p_end, 'pending')
    RETURNING booking_id INTO v_id;

    RETURN v_id;
END;
$$;

-- ---------------------------------------------------------------------
-- ลูกค้ายกเลิกการจองของตัวเอง (เฉพาะที่ยังไม่เช็กอิน)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_my_booking(p_booking_id INT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cust INT := public.current_customer_id();
    v_b    bookings%ROWTYPE;
BEGIN
    IF v_cust IS NULL THEN
        RAISE EXCEPTION 'ต้องเข้าสู่ระบบด้วยบัญชีลูกค้า' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_b FROM bookings WHERE booking_id = p_booking_id AND customer_id = v_cust;
    IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบการจองนี้ในบัญชีของคุณ' USING ERRCODE = 'P0002'; END IF;
    IF v_b.status NOT IN ('pending', 'confirmed') THEN
        RAISE EXCEPTION 'ยกเลิกได้เฉพาะการจองที่ยังไม่เช็กอิน (สถานะปัจจุบัน: %)', v_b.status USING ERRCODE = 'P0001';
    END IF;
    UPDATE bookings SET status = 'cancelled' WHERE booking_id = p_booking_id;
END;
$$;

REVOKE ALL ON FUNCTION public.rooms_availability(DATE, DATE)      FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.book_room(INT, INT, DATE, DATE)     FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_my_booking(INT)              FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rooms_availability(DATE, DATE)   TO authenticated;
GRANT EXECUTE ON FUNCTION public.book_room(INT, INT, DATE, DATE)  TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_my_booking(INT)           TO authenticated;
