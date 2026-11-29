-- =====================================================================
-- 05_admin.sql | สิทธิ์ Admin + อีเมลผู้ดูแล + จัดการ role ผู้ใช้   (รันซ้ำได้)
-- รันหลัง 01-04
--
-- กติกาการได้เป็น admin (เกิดตอน "ยืนยันอีเมลแล้ว" เท่านั้น ตั้งแต่สมัครอย่างเดียวยังไม่พอ)
--  A) ถ้าตาราง admin_emails "มีรายการ"  -> เฉพาะอีเมลที่อยู่ในรายการเท่านั้นที่ได้เป็น admin (โหมดเข้มงวด แนะนำ)
--  B) ถ้าตาราง admin_emails "ว่าง"      -> ผู้ที่ยืนยันอีเมลเป็นคนแรกของระบบได้เป็น admin (โหมดเริ่มต้น)
--  - แถว admin ใน 02_seed.sql (auth_id เป็น NULL) ไม่นับ เพราะล็อกอินไม่ได้
--  - หลังจากนั้น admin เพิ่ม/ลบอีเมลผู้ดูแลได้ที่หน้า "ตั้งค่า" และเปลี่ยน role ที่หน้า "จัดการผู้ใช้"
--  - ต้องเหลือ admin อย่างน้อย 1 คนเสมอ
--
-- วิธีตั้งค่าครั้งแรก (โหมดเข้มงวด):
--     INSERT INTO admin_emails (email) VALUES ('อีเมลของคุณ@gmail.com');
--   จะเพิ่มก่อนหรือหลังสมัครก็ได้ ถ้าสมัครและยืนยันอีเมลไปแล้ว ระบบจะเลื่อนเป็น admin ให้ทันทีที่เพิ่มอีเมล
--
-- ⚠️ ต้องเปิด "Confirm email" ที่ Supabase > Authentication > Sign In / Providers > Email
--    ถ้าปิดอยู่ ใครสมัครด้วยอีเมลในรายการก็ได้เป็น admin ทันทีโดยไม่ต้องยืนยันว่าเป็นเจ้าของอีเมล
-- =====================================================================

-- ---------------------------------------------------------------------
-- ตารางอีเมลผู้ดูแล
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_emails (
    email     VARCHAR(100) PRIMARY KEY,
    added_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT chk_admin_emails_lower CHECK (email = lower(email))
);

CREATE OR REPLACE FUNCTION public.admin_emails_normalize()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.email := lower(btrim(NEW.email));
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS admin_emails_normalize_trg ON admin_emails;
CREATE TRIGGER admin_emails_normalize_trg
    BEFORE INSERT OR UPDATE ON admin_emails
    FOR EACH ROW EXECUTE FUNCTION public.admin_emails_normalize();

ALTER TABLE admin_emails ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admin_emails_admin_all ON admin_emails;
CREATE POLICY admin_emails_admin_all ON admin_emails FOR ALL TO authenticated
    USING (is_admin()) WITH CHECK (is_admin());

-- ---------------------------------------------------------------------
-- ตัวช่วย: เลื่อนบัญชีนี้เป็น admin ถ้าเข้าเงื่อนไขข้างบน
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.promote_first_admin(p_auth_id UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id INT;
    v_email   TEXT;
BEGIN
    PERFORM pg_advisory_xact_lock(313);          -- กันสองคนยืนยันพร้อมกันแล้วเป็น admin ทั้งคู่ (โหมดเริ่มต้น)

    SELECT user_id, lower(email) INTO v_user_id, v_email FROM users WHERE auth_id = p_auth_id;
    IF v_user_id IS NULL THEN RETURN; END IF;

    IF EXISTS (SELECT 1 FROM admin_emails) THEN
        -- โหมดเข้มงวด: ต้องอยู่ในรายการอีเมลผู้ดูแล
        IF NOT EXISTS (SELECT 1 FROM admin_emails WHERE email = v_email) THEN RETURN; END IF;
    ELSE
        -- โหมดเริ่มต้น: คนแรกที่ยืนยันอีเมล
        IF EXISTS (SELECT 1 FROM users WHERE role = 'admin' AND auth_id IS NOT NULL AND auth_id <> p_auth_id) THEN
            RETURN;
        END IF;
    END IF;

    UPDATE users SET role = 'admin' WHERE user_id = v_user_id;
    INSERT INTO staffs (user_id, position) VALUES (v_user_id, 'ผู้ดูแลระบบ')
    ON CONFLICT (user_id) DO NOTHING;
END;
$$;

-- ทริกเกอร์ A: ตอนอีเมลถูกยืนยัน (email_confirmed_at เปลี่ยนจาก NULL เป็นมีค่า)
CREATE OR REPLACE FUNCTION public.handle_auth_user_confirmed()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM public.promote_first_admin(NEW.id);
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_confirmed
    AFTER UPDATE OF email_confirmed_at ON auth.users
    FOR EACH ROW
    WHEN (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL)
    EXECUTE FUNCTION public.handle_auth_user_confirmed();

-- ทริกเกอร์ B: กรณีสร้างบัญชีแล้วถือว่ายืนยันทันที (เช่น ปิด Confirm email)
-- ชื่อเรียงหลัง on_auth_user_created จึงทำงานหลังสร้างแถวใน users แล้ว
DROP TRIGGER IF EXISTS on_auth_user_created_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_created_confirmed
    AFTER INSERT ON auth.users
    FOR EACH ROW
    WHEN (NEW.email_confirmed_at IS NOT NULL)
    EXECUTE FUNCTION public.handle_auth_user_confirmed();

-- ทริกเกอร์ C: เพิ่มอีเมลเข้า admin_emails -> ถ้าเจ้าของอีเมลสมัครและยืนยันไว้แล้ว เลื่อนเป็น admin ทันที
CREATE OR REPLACE FUNCTION public.handle_admin_email_added()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN SELECT au.id FROM auth.users au
             WHERE lower(au.email) = NEW.email AND au.email_confirmed_at IS NOT NULL
    LOOP
        PERFORM public.promote_first_admin(r.id);
    END LOOP;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS on_admin_email_added ON admin_emails;
CREATE TRIGGER on_admin_email_added
    AFTER INSERT ON admin_emails
    FOR EACH ROW EXECUTE FUNCTION public.handle_admin_email_added();

-- ---------------------------------------------------------------------
-- RPC: admin เปลี่ยน role ของผู้ใช้ (ผ่านหน้าเว็บ "จัดการผู้ใช้")
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_role(p_user_id INT, p_role TEXT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT is_admin() THEN
        RAISE EXCEPTION 'เฉพาะ admin เท่านั้นที่เปลี่ยน role ได้' USING ERRCODE = '42501';
    END IF;
    IF p_role NOT IN ('customer', 'staff', 'admin') THEN
        RAISE EXCEPTION 'role ไม่ถูกต้อง' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_user_id) THEN
        RAISE EXCEPTION 'ไม่พบผู้ใช้' USING ERRCODE = 'P0002';
    END IF;

    -- ห้ามลด admin คนสุดท้าย
    IF p_role <> 'admin'
       AND (SELECT role FROM users WHERE user_id = p_user_id) = 'admin'
       AND NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin' AND auth_id IS NOT NULL AND user_id <> p_user_id) THEN
        RAISE EXCEPTION 'ต้องมี admin อย่างน้อย 1 คน' USING ERRCODE = 'P0001';
    END IF;

    UPDATE users SET role = p_role WHERE user_id = p_user_id;

    IF p_role IN ('staff', 'admin') THEN
        INSERT INTO staffs (user_id, position)
        VALUES (p_user_id, CASE WHEN p_role = 'admin' THEN 'ผู้ดูแลระบบ' ELSE 'พนักงาน' END)
        ON CONFLICT (user_id) DO NOTHING;
    ELSE
        INSERT INTO customers (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
    END IF;
END;
$$;

-- Supabase ให้สิทธิ์ EXECUTE กับ anon/authenticated โดยตรงตั้งแต่สร้างฟังก์ชัน การ REVOKE จาก PUBLIC อย่างเดียวจึงไม่พอ
REVOKE ALL ON FUNCTION public.admin_set_role(INT, TEXT)     FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.promote_first_admin(UUID)     FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_admin_email_added()    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_role(INT, TEXT)  TO authenticated;

-- ---------------------------------------------------------------------
-- สิทธิ์ระดับตาราง/View ให้ผู้ที่ล็อกอิน (RLS คุมแถวอีกชั้น) — ครอบคลุมตารางจาก 01, View จาก 03 และ admin_emails
-- รันไฟล์นี้ซ้ำเพื่อซ่อมสิทธิ์ได้ (เช่น หลังล้าง schema แล้วเจอ "permission denied for table ...")
-- ---------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- ---------------------------------------------------------------------
-- ซ่อมโปรไฟล์: บัญชีใน Supabase Auth ที่สมัครไว้ก่อนหน้า (เช่น ก่อนล้างฐานข้อมูล/โหลด seed ใหม่) แต่ยังไม่มีแถวใน users
-- -> สร้างโปรไฟล์ + customers ให้ แล้วเลื่อนเป็น admin ตามกติกาข้างบน   (รันซ้ำได้)
-- ---------------------------------------------------------------------
INSERT INTO users (auth_id, full_name, email)
SELECT au.id, COALESCE(au.raw_user_meta_data ->> 'full_name', split_part(au.email, '@', 1)), au.email
FROM auth.users au
WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.auth_id = au.id OR u.email = au.email);

INSERT INTO customers (user_id)
SELECT u.user_id FROM users u WHERE u.role = 'customer' AND u.auth_id IS NOT NULL
ON CONFLICT (user_id) DO NOTHING;

SELECT public.promote_first_admin(au.id) FROM auth.users au WHERE au.email_confirmed_at IS NOT NULL;
