# CLAUDE.md — PawHouse & Stay

คำแนะนำสำหรับ Claude ที่ทำงานในโปรเจกต์นี้ (อ่านก่อนแก้โค้ดทุกครั้ง) · รายละเอียดการติดตั้งสำหรับคนอ่านอยู่ใน `README.md`

## โปรเจกต์คืออะไร
Mini project วิชา AIE313 Database System: ร้านค้าอุปกรณ์สัตว์เลี้ยง + รับฝากสัตว์เลี้ยง (จองห้องออนไลน์) + โรงพยาบาลสัตว์ Partner
Stack: Supabase (PostgreSQL 15+, Auth, RLS, Edge Function) · HTML/CSS/JavaScript ล้วน (ไม่มี build, ไม่มี framework) · Deploy บน Vercel (Root Directory = `web`)

## โครงสร้าง
```
web/index.html            หน้าแรก (Home, ไม่ต้อง login) + หน้าเข้าสู่ระบบเดียวของทุกคน + หน้าลูกค้า: สัตว์เลี้ยง, ดูสถานะห้อง, จองห้อง, การจองของฉัน (role admin -> ส่งไป admin.html)
web/admin.html            หน้าหลังบ้าน (ไม่มี login ของตัวเอง ไม่มี session -> กลับ index.html): Dashboard/CRUD/Views/ผู้ใช้/ตั้งค่า/Chat
web/js/config.js          ADMIN_EMAILS, SUPABASE_URL, SUPABASE_KEY (Publishable เท่านั้น)
web/js/{utils,connect,auth-ui,art}.js   ใช้ร่วมสองหน้า (art = ภาพ SVG สัตว์เลี้ยง/ห้อง)
web/js/customer/*.js      app, home, rooms, bookings, pets (หน้าลูกค้า; home ใช้ข้อมูลห้องตั้งต้นเพราะ anon อ่าน rooms ไม่ได้)
web/js/{admin-app,settings,admin,crud,views,dashboard,chat}.js   หน้าหลังบ้าน
web/css/customer.css      หน้าลูกค้า   web/css/style.css   หน้าหลังบ้าน
supabase/functions/chat/index.ts   Edge Function (Deno) — Gemini function calling
sql/01_schema … 05_admin, analysis_queries.sql
```

## กฎสำคัญ (ห้ามฝ่า)
1. **ห้ามใส่ความลับในโค้ด/ไฟล์ใน repo**: Secret key (`sb_secret_...`), service_role, `GEMINI_API_KEY` หรือ API key ใดๆ — key ของ LLM อยู่ใน `supabase secrets` เท่านั้น ในเว็บใช้ได้แค่ Publishable key
2. **SQL มี 5 ไฟล์หลักเท่านั้น** (`01`→`05`) เวลาเปลี่ยน schema/ฟังก์ชัน ให้ **แก้ในไฟล์เดิม** ห้ามสร้างไฟล์แพตช์ใหม่ (06, 07, …) — เจ้าของโปรเจกต์ต้องการแบบนี้ชัดเจน
3. ทุกไฟล์ SQL ต้อง **รันซ้ำได้** (`CREATE OR REPLACE`, `IF NOT EXISTS`, `DROP TRIGGER/POLICY IF EXISTS`) ยกเว้น `02_seed.sql` ที่รันบนฐานว่างครั้งเดียว
4. **เวลาเป็นเวลาไทย**: คอลัมน์เวลาใช้ `TIMESTAMPTZ`, ฐานข้อมูลตั้ง `timezone = 'Asia/Bangkok'`, การคิด "วันนี้"/รายเดือนใช้ `AT TIME ZONE 'Asia/Bangkok'`, ข้อมูล seed เขียนเวลาแบบ `+07`
5. **ความปลอดภัยอยู่ในฐานข้อมูล ไม่ใช่หน้าเว็บ**: ทุกตารางเปิด RLS; การตรวจในหน้าเว็บ (เช่น `ADMIN_EMAILS`) เป็นแค่ UX
6. ข้อความที่ผู้ใช้เห็น (UI, error ใน RAISE EXCEPTION, toast) เป็น **ภาษาไทย**

## ฐานข้อมูล — สิ่งที่ต้องรู้
- ลำดับรัน: `01_schema` → `02_seed` → `03_views` → `04_chat_functions` → `05_admin`
- 13 ตาราง: users, customers, staffs, pets, rooms, bookings, products, orders, order_items, vet_hospitals, medical_records, care_logs, chat_logs (+ `admin_emails` ใน 05)
- `users` = โปรไฟล์ทุก role (`customer|staff|admin`), `auth_id` ผูก `auth.users`; trigger `on_auth_user_created` สร้าง users+customers ให้เมื่อสมัคร
- Helper (SECURITY DEFINER): `is_staff()`, `is_admin()`, `current_user_id()`, `current_customer_id()` — ใช้ใน policy
- ลูกค้ามีสัตว์ได้หลายตัว (≤ 10, ชื่อไม่ซ้ำภายในลูกค้า: `uq_pets_customer_name`, trigger `pets_limit`)
- `bookings`: EXCLUDE `excl_bookings_no_overlap` (daterange `'[]'`, ไม่นับ cancelled) กันห้องซ้อน → error 23P01; `checked_in_at/checked_out_at` ประทับโดย trigger `bookings_stamp_times`; `rooms.status` sync โดย trigger `bookings_sync_room_status`
- `rooms.pet_group` (`dog|cat|small`) ต้องตรงกับ `pet_group_of(pets.type)`
- ลูกค้า **ไม่มี policy INSERT bookings** — จองผ่าน RPC `book_room()` เท่านั้น; ดูห้องว่างด้วย `rooms_availability(start,end)`; ยกเลิกด้วย `cancel_my_booking(id)` (ทั้งหมดอยู่ใน `04`)
- Admin: ได้สิทธิ์เมื่อยืนยันอีเมลและอีเมลอยู่ใน `admin_emails` (ตารางว่าง = คนแรกที่ยืนยันเป็น admin) ผ่าน `promote_first_admin()`; เปลี่ยน role ด้วย `admin_set_role()` (ต้องเหลือ admin ≥ 1)
- Views (03) มี `security_invoker = true` เพื่อให้ RLS ของผู้เรียกทำงาน
- Seed: ม.ค. 2025 – 13 พ.ย. 2026, ห้ามมีเหตุการณ์หลัง "ตอนนี้"; ลูกค้าหลายตัวเช็กอินวันเดียวกันห่างกันไม่กี่นาที; อีเมล seed เป็น `@pawhouse.example` / `@example.com`

## Frontend — แนวทางเขียนโค้ด
- Script แบบ classic `<script src>` (ไม่ใช่ module) แชร์ global: `sb` (supabase client), `state`, `CONFIG`, helper `$`, `$$`, `esc`, `toast`, `errMsg`, `tableHtml`, `THB`, `confirmBox` (ใช้แทน `confirm()`), `Art.pet/room`
- แต่ละหน้าย่อยเป็น IIFE คืน object (`const Rooms = (() => { … return { init, open }; })();`) และมี `init()` ผูก event ครั้งเดียว
- โหลด supabase-js@2 และ Chart.js จาก CDN; ห้ามเพิ่ม build step / npm dependency ในเว็บ
- **escape ทุกค่าจากฐานข้อมูลด้วย `esc()`** ก่อนใส่ใน `innerHTML`
- แปลง error ด้วย `errMsg()` (map 23P01/23503/23505/23514/23502/42501 เป็นภาษาไทย); error จาก RPC ที่ RAISE ภาษาไทยแล้วใช้ `error.message` ได้เลย
- อย่าเรียก Supabase ตรงๆ ใน callback ของ `onAuthStateChange` — ใช้ `setTimeout(…, 0)`
- Connection: `config.js` ก่อน ถ้าว่างจึงใช้ localStorage key `pawhouse_supabase`; `Connect.checkKey()` ปฏิเสธ secret/service_role
- ดีไซน์ทั้งสองหน้า: แนวคิด "ผังอาคาร" (แปลนสถาปนิก) พื้นขาวลายตาราง เส้นหมึก 1.5px มุมเกือบเหลี่ยม (3–4px) สี Ink `#0E1A2B`, Blue `#1D3FD1`, Yellow `#FFE14D` (สิ่งที่เลือก/เมนูที่เปิด), Red `#D92D20`, Mute `#55617A`; ฟอนต์ Bai Jamjuree (หัวข้อ) + Anuphan (เนื้อหา) — รักษาโทนนี้
- หน้าจองห้องเป็นแปลนชั้นที่สร้างจาก `rooms_availability`: 1 ปีกต่อ `pet_group`, ห้องแต่ละประเภทแบ่งครึ่งสองฝั่งทางเดิน, ห้อง Deluxe กว้าง 2 ช่อง; ไม่ว่าง = ลายแรเงา, ปิดปรับปรุง = ลายไขว้แดง, เลือก = เหลือง
- Dashboard: หัวข้อหน้า/หัวข้อกราฟเขียนเป็น "ผลการวิเคราะห์" ที่คำนวณจากข้อมูล ค่าสูงสุดสีน้ำเงิน ค่าอื่นสีเทา `#C3CADB`

## Edge Function (Chat)
- `supabase/functions/chat/index.ts`: รับ JWT ผู้ใช้ → `auth.getUser()` → สร้าง client ด้วย JWT ผู้ใช้ (RLS ทำงาน) → Gemini function calling วนสูงสุด 4 รอบ
- Tools: `search_products`, `sales_by_category`, `top_customers`, `query_view` (whitelist 8 views, LIMIT ≤ 50) — อ่านอย่างเดียว
- ปฏิเสธคำถามอันตราย (DELETE/DROP/UPDATE …) ด้วย regex และบันทึก `chat_logs.is_blocked`
- Secrets: `GEMINI_API_KEY`, `PUBLISHABLE_KEY`, (ไม่บังคับ) `GEMINI_MODEL` · deploy: `supabase functions deploy chat --no-verify-jwt`

## คำสั่งที่ใช้บ่อย
```bash
# รันเว็บในเครื่อง (ต้องผ่าน http ไม่ใช่เปิดไฟล์ตรง)
cd web && python -m http.server 3000

# Edge Function
supabase link --project-ref <Project ID>
supabase secrets set GEMINI_API_KEY=<key> PUBLISHABLE_KEY=sb_publishable_xxx
supabase functions deploy chat --no-verify-jwt
supabase functions logs chat

# ทดสอบ SQL กับ Postgres ในเครื่อง (ต้องมี stub schema auth: auth.users, auth.uid(), roles anon/authenticated)
psql -d test -v ON_ERROR_STOP=1 -f sql/01_schema.sql   # แล้ว 02 → 05
```

## เช็กลิสต์ก่อนส่งงาน
- [ ] ไม่มี key ลับในไฟล์ใดๆ (`grep -rnE "sb_secret_|service_role|AIza|gsk_" .`)
- [ ] SQL 01→05 รันบนฐานว่างได้ครบ และรัน 03/04/05 ซ้ำได้
- [ ] ไม่มี error ใน console ของ `index.html` และ `admin.html`
- [ ] ข้อความใหม่เป็นภาษาไทย และค่าจาก DB ผ่าน `esc()`
- [ ] ถ้าแก้ schema ให้อัปเดต `README.md` ด้วย
