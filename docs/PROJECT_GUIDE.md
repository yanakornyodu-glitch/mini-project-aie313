# คู่มือโปรเจกต์ PawHouse & Stay

อ่านไฟล์นี้เพื่อเข้าใจว่าแต่ละไฟล์ทำอะไร ทำงานต่อกันอย่างไร และตอบคำถามอาจารย์ได้
(ขั้นตอนติดตั้งอยู่ใน `README.md` · กฎสำหรับคนแก้โค้ดอยู่ใน `CLAUDE.md`)

---

## 1. ภาพรวมใน 1 นาที

ระบบรวม 3 ธุรกิจไว้ในฐานข้อมูลเดียว: **รับฝากสัตว์เลี้ยง** (จองห้องออนไลน์), **ร้านอุปกรณ์สัตว์เลี้ยง** และ **โรงพยาบาลสัตว์ Partner**

```mermaid
flowchart LR
  U1[ลูกค้า] --> W[เว็บ web/ บน Vercel<br>HTML + CSS + JS ล้วน]
  U2[ผู้ดูแลระบบ] --> W
  W -- supabase-js + Publishable key --> A[Supabase Auth<br>สมัคร / ล็อกอิน]
  W -- อ่าน/เขียนตาราง, เรียก RPC --> DB[(PostgreSQL<br>13 ตาราง + RLS + Trigger + View)]
  W -- คำถาม Chat + JWT --> F[Edge Function chat<br>supabase/functions/chat]
  F -- เลือก Tool --> G[Google Gemini]
  F -- อ่านด้วยสิทธิ์ของผู้ถาม --> DB
```

หลักสำคัญที่สุดของโปรเจกต์: **กฎและความปลอดภัยอยู่ในฐานข้อมูล ไม่ใช่หน้าเว็บ**
หน้าเว็บใครก็แก้ได้ (เปิด DevTools) แต่ RLS, Constraint, Trigger และ RPC ทำงานในฐานข้อมูล ยิง API ตรงก็ยังโดนบังคับ

---

## 2. โครงสร้างโฟลเดอร์

```
pawhouse-stay-project/
├── web/                         ← ทั้งหมดที่ Vercel deploy (Root Directory = web)
│   ├── index.html               หน้าแรก + ล็อกอิน + หน้าลูกค้า (ทุกคนเข้าที่นี่)
│   ├── admin.html               หน้าหลังบ้าน (เฉพาะ role admin)
│   ├── css/customer.css         หน้าตาของ index.html
│   ├── css/style.css            หน้าตาของ admin.html
│   └── js/
│       ├── config.js            ตั้งค่า: URL โปรเจกต์ Supabase, Publishable key, อีเมล admin
│       ├── utils.js             ตัวช่วยที่ใช้ทุกหน้า ($, esc, toast, errMsg, confirmBox …)
│       ├── connect.js           สร้างการเชื่อมต่อ Supabase (ตัวแปร sb) + ตรวจว่าไม่ใช่ secret key
│       ├── auth-ui.js           ฟอร์มสมัคร / ล็อกอิน / ยืนยันอีเมล (ใช้ทั้งสองหน้า)
│       ├── art.js               ภาพวาด SVG สัตว์เลี้ยงและภายในห้อง
│       ├── customer/
│       │   ├── app.js           ตัวควบคุมหลักของ index.html (สลับหน้า, เช็กล็อกอิน, ส่ง admin ไปหลังบ้าน)
│       │   ├── home.js          หน้าแรก (Home)
│       │   ├── rooms.js         แปลนห้อง + จองห้อง
│       │   ├── bookings.js      การจองของฉัน + บันทึกการดูแล/การรักษา
│       │   └── pets.js          สัตว์เลี้ยงของฉัน
│       ├── admin-app.js         ตัวควบคุมหลักของ admin.html
│       ├── dashboard.js         Dashboard 4 กราฟ (Chart.js)
│       ├── crud.js              จัดการข้อมูล 9 ตาราง (เพิ่ม/แก้/ลบ)
│       ├── views.js             ดูข้อมูลจาก View 8 ตัว + ดาวน์โหลด CSV
│       ├── admin.js             จัดการผู้ใช้ / เปลี่ยน role
│       ├── settings.js          ตั้งค่าการเชื่อมต่อ + รายชื่ออีเมลผู้ดูแล
│       └── chat.js              หน้า Chat (เรียก Edge Function)
├── sql/                         ← สคริปต์ฐานข้อมูล รันใน Supabase › SQL Editor ตามลำดับ
│   ├── 01_schema.sql            ตาราง, Constraint, Trigger, RLS
│   ├── 02_seed.sql              ข้อมูลจำลอง (รันครั้งเดียวบนฐานว่าง)
│   ├── 03_views.sql             View 8 ตัว
│   ├── 04_chat_functions.sql    ฟังก์ชัน (RPC) ของลูกค้า + Tool ของ Chat
│   ├── 05_admin.sql             ระบบผู้ดูแล (admin_emails, เปลี่ยน role)
│   └── analysis_queries.sql     SQL วิเคราะห์ 16 คำสั่ง (ไม่ได้ใช้ในเว็บ ใช้ในรายงาน)
├── supabase/functions/chat/index.ts   Edge Function ของระบบ Chat (Deno/TypeScript)
├── docs/                        ← รายงาน, Dataset, คู่มือนี้, เครื่องมือสร้างรายงาน
├── README.md                    วิธีติดตั้งทั้งระบบ
├── CLAUDE.md                    กฎของโปรเจกต์ (สำหรับคน/AI ที่แก้โค้ด)
└── .gitignore                   ไฟล์ที่ไม่ขึ้น GitHub (.env, node_modules)
```

---

## 3. "ถ้าอยากเปลี่ยน … ต้องแก้ไฟล์ไหน"

| อยากเปลี่ยน | แก้ที่ | หมายเหตุ |
|---|---|---|
| ชื่อบนแท็บเบราว์เซอร์ (title) หน้าลูกค้า | `web/index.html` บรรทัด `<title>` | **เปลี่ยนเฉพาะ index.html** หน้าหลังบ้านมี `<title>` ของตัวเองใน `web/admin.html` |
| ไอคอนบนแท็บ (favicon รูปอุ้งเท้า) | `<link rel="icon">` ใน `<head>` ของทั้งสองไฟล์ html | เป็น SVG ฝังในบรรทัดเดียว (data URI) |
| ชื่อร้าน / โลโก้มุมซ้ายบน | `web/index.html`, `web/admin.html` (คำว่า PawHouse &amp; Stay ใน `.logo`) | มีหลายจุดในหน้าเดียว (หน้าแรก, ล็อกอิน, แถบบน) |
| ข้อความบนหน้าแรก | `web/index.html` ส่วน `<div id="home-view">` | คำอธิบายห้อง 4 แบบอยู่ใน `web/js/customer/home.js` (`INFO`) |
| ราคา/จำนวนห้องบนหน้าแรก | `web/js/customer/home.js` (ตัวแปร `rooms`) | คนที่ยังไม่ล็อกอินอ่านตาราง rooms ไม่ได้ (RLS) จึงต้องเขียนไว้ในโค้ด ลูกค้าที่ล็อกอินแล้วจะเห็นราคาจริงจากฐานข้อมูล |
| ราคาห้องจริงที่ใช้จอง | ตาราง `rooms` (แก้ผ่านหลังบ้าน › จัดการข้อมูล) | ไม่ต้องแก้โค้ด |
| เพิ่มห้องใหม่บนแปลน | เพิ่มแถวในตาราง `rooms` ผ่านหลังบ้าน | แปลนวาดจากผลของ `rooms_availability()` ห้องใหม่ขึ้นเอง |
| สี / ฟอนต์ ทั้งหน้า | ตัวแปร `--ink --blue --yellow …` ใน `:root` ของ `customer.css` / `style.css` | ฟอนต์โหลดจาก Google Fonts ในบรรทัด `<link>` ของ html |
| ต่อกับโปรเจกต์ Supabase อื่น | `web/js/config.js` (`SUPABASE_URL`, `SUPABASE_KEY`) | ใส่ได้แค่ **Publishable key** ห้าม secret / service_role |
| อีเมลที่ขึ้นข้อความ "จะไปหน้าหลังบ้าน" | `web/js/config.js` (`ADMIN_EMAILS`) | **เป็นแค่ข้อความช่วย** สิทธิ์ admin จริงมาจากตาราง `admin_emails` + role ในตาราง users |
| ข้อความ error ภาษาไทย (เช่น จองซ้อน) | `web/js/utils.js` ฟังก์ชัน `errMsg()` | แปลงรหัส error ของ PostgreSQL (23P01, 23503, 23505, 23514, 42501) |
| ข้อความ error ตอนจองห้อง (เช่น ห้องไม่เหมาะกับสัตว์) | `sql/04_chat_functions.sql` ใน `book_room()` (`RAISE EXCEPTION`) | แก้แล้วต้องรัน 04 ใหม่บน Supabase |
| ตารางที่แก้ได้ในหน้า "จัดการข้อมูล" / ช่องในฟอร์ม | `web/js/crud.js` ตัวแปร `TABLES` | config-driven: เพิ่มตารางหรือช่องได้ที่เดียว |
| รายชื่อ View ในหน้า View | `web/js/views.js` ตัวแปร `LIST` | View เองอยู่ใน `sql/03_views.sql` |
| กราฟใน Dashboard | `web/js/dashboard.js` | ข้อมูลมาจาก View ใน 03 |
| ตัวอย่างคำถามในหน้า Chat | `web/js/chat.js` ตัวแปร `SAMPLES` | |
| สิ่งที่ Chat ทำได้ (Tool, System Prompt) | `supabase/functions/chat/index.ts` | แก้แล้วต้อง `supabase functions deploy chat --no-verify-jwt` |
| โครงสร้างตาราง / Constraint / RLS | `sql/01_schema.sql` | แก้ในไฟล์เดิม ห้ามสร้างไฟล์ 06, 07 (กฎของกลุ่ม) |

**แก้เว็บแล้วขึ้นจริงเมื่อไร:** push เข้า branch `main` บน GitHub → Vercel deploy เองภายใน 1–2 นาที
**แก้ SQL แล้วขึ้นจริงเมื่อไร:** ต้องเอาไฟล์ไปรันใน Supabase › SQL Editor เอง (Vercel ไม่เกี่ยวกับฐานข้อมูล)

---

## 4. ฝั่งเว็บ (web/) ทีละไฟล์

### ทำไมไม่มี React / build step
เว็บเป็น HTML, CSS, JavaScript ล้วน โหลดไลบรารีจาก CDN 2 ตัว: `supabase-js@2` (คุยกับ Supabase) และ `Chart.js` (กราฟ เฉพาะหลังบ้าน)
ไฟล์ JS โหลดด้วย `<script src>` แบบธรรมดา **ลำดับสำคัญ**: `config.js` → `utils.js` → `art.js` → `connect.js` → `auth-ui.js` → ไฟล์หน้าย่อย → `app.js` ตัวสุดท้าย
ทุกไฟล์ใช้ตัวแปรร่วมกัน เช่น `sb` (การเชื่อมต่อ Supabase), `state` (ผู้ใช้ปัจจุบัน), `CONFIG`

แต่ละหน้าย่อยเขียนเป็นก้อนเดียว (IIFE) เช่น `const Rooms = (() => { … return { init, open }; })();`
`init()` ผูกปุ่มครั้งเดียวตอนโหลด, `open()` / `load()` เรียกทุกครั้งที่เปิดหน้านั้น

### ไฟล์ใช้ร่วม
- **config.js** — ค่าตั้งค่า 3 อย่าง: `ADMIN_EMAILS`, `SUPABASE_URL`, `SUPABASE_KEY` (Publishable key เปิดเผยได้ เพราะความปลอดภัยมาจาก RLS)
- **connect.js** — `Connect.client(url, key)` สร้างตัวแปร `sb` · `checkKey()` ปฏิเสธถ้าเผลอใส่ secret/service_role · ถ้า config.js ว่างจะใช้ค่าที่จำไว้ใน localStorage key `pawhouse_supabase`
- **utils.js** — `$`/`$$` (เลือก element), **`esc()`** (กัน XSS: ทุกค่าจากฐานข้อมูลต้องผ่านก่อนใส่ `innerHTML`), `toast()` (แจ้งเตือนมุมจอ), `confirmBox()` (กล่องยืนยันแทน `confirm()`), `errMsg()` (แปล error เป็นไทย), `tableHtml()`, `toCsv()`, `download()`, `THB()` (จัดรูปแบบเงิน)
- **auth-ui.js** — ส่งฟอร์มสมัคร (`sb.auth.signUp`) / ล็อกอิน (`signInWithPassword`) / ส่งอีเมลยืนยันซ้ำ · ลิงก์ยืนยันในอีเมลพากลับมาหน้าเดิม
- **art.js** — `Art.pet(type)` วาดหน้าสัตว์, `Art.room(room)` วาดภายในห้องตามกลุ่มสัตว์ (ไม่มีไฟล์รูปเลย ทุกภาพเป็น SVG ในโค้ด)

### หน้าลูกค้า (index.html)
- **customer/app.js** — เริ่มทำงานที่ `main()`:
  1. ถ้ายังไม่ได้ตั้งค่า Supabase → แสดงหน้าแรก (ปุ่มจองจะบอกว่ายังไม่เปิดให้บริการ)
  2. มี session (ล็อกอินอยู่) → `enterApp()` อ่านโปรไฟล์จาก `users` ถ้า **role = admin → ส่งไป admin.html** ถ้าเป็นลูกค้า → เปิดแปลนห้อง
  3. ไม่มี session → หน้าแรก
  - `showView()` สลับระหว่าง หน้าแรก / ล็อกอิน / แอป · `goto()` สลับหน้าย่อยในแอป
  - ข้อควรระวังที่เขียนไว้ในโค้ด: ห้ามเรียก Supabase ตรงๆ ใน `onAuthStateChange` (ค้าง) จึงใช้ `setTimeout(…, 0)`
- **customer/home.js** — หน้าแรก: การ์ดห้อง 4 แบบ, บริการ, วิธีจอง, เกี่ยวกับเรา · ปุ่ม "จองห้องพัก" ถ้ายังไม่ล็อกอินพาไปหน้าล็อกอิน ถ้าล็อกอินแล้วพาไปแปลน
- **customer/rooms.js** — เลือกสัตว์ + ช่วงวันที่ → เรียก `rooms_availability(start, end)` → วาดแปลน 1 ปีกต่อกลุ่มสัตว์ (dog/cat/small) → แตะห้อง → ยืนยัน → เรียก `book_room()` · มีปุ่มเพิ่มสัตว์เลี้ยงในหน้านี้
- **customer/bookings.js** — อ่านตาราง `bookings` พร้อม `care_logs`, `medical_records` (RLS ส่งมาเฉพาะของตัวเอง) · ยกเลิกด้วย `cancel_my_booking()`
- **customer/pets.js** — เพิ่ม/แก้/ลบ สัตว์เลี้ยง (เขียนตาราง `pets` ตรง เพราะ RLS อนุญาตให้เจ้าของจัดการของตัวเอง) · สูงสุด 10 ตัว

### หน้าหลังบ้าน (admin.html)
- **admin-app.js** — ไม่มีหน้า login ของตัวเอง: ไม่มี session → กลับ index.html · role ไม่ใช่ admin → หน้า "ไม่มีสิทธิ์" · เมนูซ้าย 6 หน้า
- **dashboard.js** — 4 กราฟ: รายได้รายเดือน (`v_monthly_revenue`), ยอดขายแยกหมวด (`v_product_sales`), รายได้ตามประเภทห้อง (`v_room_type_performance`), เคสโรงพยาบาล (`v_vet_hospital_summary`) + รายการสัตว์ที่พักอยู่ (`v_booking_detail`) + สินค้าใกล้หมด (`v_low_stock_products`) · หัวข้อกราฟคำนวณจากข้อมูล ค่าสูงสุดสีน้ำเงิน
- **crud.js** — หน้า "จัดการข้อมูล" 9 ตาราง ตั้งค่าที่ตัวแปร `TABLES` (ช่อง, ชนิด, ค่าบังคับ) · ช่องที่เป็น FK แสดงเป็น dropdown ที่อ่านง่าย (`LOOKUPS`)
- **views.js** — เลือก View → แสดงตาราง → ดาวน์โหลด CSV
- **admin.js** — รายชื่อผู้ใช้ + เปลี่ยน role ผ่าน `admin_set_role()`
- **settings.js** — ข้อมูลการเชื่อมต่อ, รายชื่อ `admin_emails`, ปุ่มดาวน์โหลด config.js
- **chat.js** — ส่งคำถามไป `sb.functions.invoke("chat")` แสดงคำตอบ + "หลักฐาน" (ชื่อ Tool, พารามิเตอร์, ตารางผลลัพธ์) · โหลดประวัติ 10 รายการล่าสุดจาก `chat_logs`

---

## 5. ฐานข้อมูล (sql/)

ลำดับรัน: **01 → 02 → 03 → 04 → 05** · ไฟล์ 01, 03, 04, 05 รันซ้ำได้ (ใช้ `CREATE OR REPLACE`, `IF NOT EXISTS`, `DROP … IF EXISTS`) · 02 รันครั้งเดียวบนฐานว่าง

### 01_schema.sql — โครงสร้างทั้งหมด
1. **Extension `btree_gist`** — จำเป็นสำหรับ Constraint กันจองซ้อน
2. **Timezone Asia/Bangkok** — เวลาในระบบเป็นเวลาไทย คอลัมน์เวลาใช้ `TIMESTAMPTZ`
3. **13 ตาราง** (แต่ละตารางมี PK, FK, CHECK)

| ตาราง | เก็บอะไร | Constraint เด่น |
|---|---|---|
| users | โปรไฟล์ทุกคน (ลูกค้า/พนักงาน/admin) ผูกกับ Supabase Auth ด้วย `auth_id` | role ∈ customer/staff/admin, email ไม่ซ้ำ, เบอร์ขึ้นต้น 0 |
| customers | ข้อมูลเฉพาะลูกค้า (ที่อยู่, ผู้ติดต่อฉุกเฉิน) | user_id UNIQUE → 1:1 กับ users |
| staffs | ข้อมูลเฉพาะพนักงาน (ตำแหน่ง, วันเริ่มงาน) | user_id UNIQUE → 1:1 |
| pets | สัตว์เลี้ยง | ชนิด 6 แบบ, อายุ 0–40, ชื่อไม่ซ้ำในเจ้าของเดียวกัน, ≤ 10 ตัว |
| rooms | ห้องพัก 30 ห้อง | ราคา > 0, pet_group dog/cat/small, status available/occupied/maintenance |
| bookings | การจอง | end ≥ start, **EXCLUDE กันห้องเดียวกันช่วงวันซ้อน** |
| products | สินค้า | ราคา ≥ 0, สต็อก ≥ 0 |
| orders | ใบสั่งซื้อ (ผูกกับการจองได้ ถ้าซื้อระหว่างฝาก) | ยอดรวม ≥ 0 |
| order_items | รายการในใบสั่งซื้อ (แตก M:N ระหว่าง orders–products) | จำนวน > 0, สินค้าซ้ำในใบเดียวไม่ได้ |
| vet_hospitals | โรงพยาบาล Partner | เบอร์ขึ้นต้น 0 |
| medical_records | การส่งรักษาระหว่างเข้าพัก | ค่ารักษา ≥ 0 |
| care_logs | บันทึกการดูแลรายวัน | — |
| chat_logs | ประวัติ Chat (คำถาม, คำตอบ, Tool ที่ใช้, ถูกปฏิเสธไหม) | — |

4. **Index** บน FK ทุกตัว (JOIN เร็ว)
5. **Trigger**
   - `on_auth_user_created` — มีคนสมัครใน Supabase Auth → สร้างแถว `users` + `customers` ให้อัตโนมัติ
   - `pets_limit` — สัตว์เกิน 10 ตัวต่อคน → ปฏิเสธ
   - `bookings_stamp_times` — เปลี่ยนสถานะเป็น checked_in/checked_out → ประทับเวลาให้
   - `bookings_sync_room_status` — สถานะห้อง (occupied/available) เปลี่ยนตามการจองเอง
6. **RLS (Row Level Security)** เปิดทุกตาราง + ฟังก์ชันช่วย `is_staff()`, `is_admin()`, `current_user_id()`, `current_customer_id()`
   - หลักการ: ลูกค้าเห็น/แก้ของตัวเอง · staff/admin จัดการทั้งหมด · rooms, products, vet_hospitals ทุกคนที่ล็อกอินอ่านได้
   - **ลูกค้าไม่มีสิทธิ์ INSERT ตาราง bookings ตรงๆ** ต้องจองผ่าน `book_room()`
   - ฟังก์ชันช่วยเป็น `SECURITY DEFINER` เพื่อให้ policy ที่ต้องอ่านตาราง users ไม่เรียกตัวเองวนซ้ำ (recursion)

### 02_seed.sql — ข้อมูลจำลอง
ม.ค. 2568 – 13 พ.ย. 2569 รวม 1,336 แถว (เช่น bookings 170, orders 180, order_items 459, care_logs 230, medical_records 70) · อีเมล `@pawhouse.example` / `@example.com` · บัญชีใน seed ไม่มี `auth_id` จึงล็อกอินไม่ได้ (ต้องสมัครใหม่เพื่อเดโม)

### 03_views.sql — View 8 ตัว
ทุกตัวตั้ง `security_invoker = true` = View ทำงานด้วยสิทธิ์ของคนที่เรียก RLS จึงยังกรองข้อมูล

| View | ทำอะไร | เทคนิค |
|---|---|---|
| v_booking_detail | รายละเอียดการจอง (ลูกค้า สัตว์ ห้อง จำนวนคืน ค่าห้อง) | INNER JOIN 5 ตาราง |
| v_room_type_performance | รายได้/จำนวนคืนต่อประเภทห้อง | LEFT JOIN + SUM … FILTER |
| v_product_sales | ยอดขายต่อสินค้า (รวมที่ยังไม่เคยขาย) | LEFT JOIN + SUM |
| v_low_stock_products | สินค้าสต็อก < 10 | WHERE |
| v_customer_spending | ยอดใช้จ่ายรวมต่อลูกค้า (ห้อง + ร้าน + ค่ารักษา) | LEFT JOIN subquery 3 ก้อน |
| v_monthly_revenue | รายได้รายเดือนแยกห้อง/ร้าน | CTE + FULL JOIN |
| v_vet_hospital_summary | เคสและค่ารักษาต่อโรงพยาบาล | LEFT JOIN + COUNT … FILTER |
| v_medical_case_detail | รายละเอียดเคสรักษา | JOIN 7 ตาราง |

### 04_chat_functions.sql — ฟังก์ชัน (RPC)
- **Tool ของ Chat** (`SECURITY INVOKER` = ใช้สิทธิ์ของผู้ถาม): `search_products()`, `sales_by_category()`, `top_customers()`
- **ฟังก์ชันของลูกค้า** (`SECURITY DEFINER` แต่ตรวจตัวตนเองข้างใน):
  - `rooms_availability(start, end)` — บอกว่าห้องไหนว่าง/ไม่ว่าง **โดยไม่เปิดเผยว่าใครจอง**
  - `book_room(pet, room, start, end)` — ตรวจ: ล็อกอินแล้ว, สัตว์เป็นของผู้เรียก, ห้องไม่ปิดปรับปรุง, ชนิดสัตว์ตรงกับห้อง, ไม่จองย้อนหลัง, ไม่เกิน 60 คืน, รอยืนยันไม่เกิน 5 รายการ → INSERT
  - `cancel_my_booking(id)` — ยกเลิกได้เฉพาะของตัวเองที่ยังไม่เช็กอิน

### 05_admin.sql — ระบบผู้ดูแล
- ตาราง `admin_emails` — อีเมลที่ยืนยันแล้วจะได้ role admin อัตโนมัติ (ถ้าตารางว่าง คนแรกที่ยืนยันอีเมลเป็น admin)
- `promote_first_admin()` + Trigger ตอนยืนยันอีเมล
- `admin_set_role()` — เปลี่ยน role ได้เฉพาะ admin และต้องเหลือ admin อย่างน้อย 1 คน

### analysis_queries.sql — SQL วิเคราะห์ 16 คำสั่ง
4 กลุ่ม กลุ่มละ 4: Join (Q1.x), Aggregate (Q2.x), Grouping (Q3.x), Statistical (Q4.x) · ไม่ได้ใช้ในเว็บ ใช้ในรายงานหัวข้อ 6 (ผลลัพธ์และการแปลความหมายอยู่ในรายงาน)

---

## 6. ระบบ Chat (supabase/functions/chat/index.ts)

เลือก **วิธี A: Tool / Function Calling** — LLM ไม่เขียน SQL เอง เลือกได้แค่ Tool ที่เตรียมไว้

1. เว็บส่งคำถาม + JWT ของผู้ใช้
2. Edge Function ตรวจผู้ใช้ด้วย `auth.getUser()`
3. ตรวจคำถามอันตรายด้วย Regular Expression (DELETE, DROP, TRUNCATE, ALTER, UPDATE … SET, INSERT INTO, "ลบข้อมูล" …) → ถ้าเจอ ปฏิเสธทันทีโดยไม่ถึง LLM และบันทึก `is_blocked = true`
4. ส่งคำถาม + System Prompt + รายการ Tool ให้ Gemini (`gemini-3.6-flash` ถ้าไม่ว่างสลับโมเดลสำรองเอง)
5. Gemini เลือก Tool → Edge Function เรียก RPC/View **ด้วย client ที่ใช้ JWT ของผู้ถาม** (RLS ทำงาน) → ส่งผลกลับให้ Gemini (วนได้ 4 รอบ)
6. ส่งคำตอบ + หลักฐาน (Tool, พารามิเตอร์, ตารางผลลัพธ์) กลับเว็บ และบันทึกลง `chat_logs`

Tool 4 ตัว: `search_products`, `sales_by_category`, `top_customers`, `query_view` (อ่าน View ใน whitelist 8 ตัว, กรองได้, LIMIT ≤ 50, ตรวจชื่อคอลัมน์)
Secrets (เก็บใน Supabase ไม่อยู่ในโค้ด): `GEMINI_API_KEY`, `PUBLISHABLE_KEY`, (ไม่บังคับ) `GEMINI_MODEL`
Deploy ด้วย `--no-verify-jwt` เพราะ function ตรวจ JWT เองในขั้นที่ 2 (และต้องตอบ CORS preflight ที่ไม่มี JWT)

---

## 7. เดินตามข้อมูล 3 เหตุการณ์

**ก) ลูกค้าจองห้อง 1 ครั้ง**
1. `rooms.js` เรียก `rooms_availability('2026-12-10','2026-12-12')` → ได้ทุกห้องพร้อม `is_available`
2. วาดแปลน ห้องไม่ว่างเป็นลายแรเงา ลูกค้าแตะห้องว่าง → กล่องยืนยัน
3. เรียก `book_room(pet, room, start, end)` → ฟังก์ชันตรวจทุกเงื่อนไข → INSERT bookings สถานะ `pending`
4. ถ้ามีคนจองห้องเดียวกันช่วงซ้อนกันก่อนหน้าเสี้ยววินาที → EXCLUDE constraint ปฏิเสธ error **23P01** → `errMsg()` แปลเป็นไทย → แปลนโหลดใหม่
5. admin เปลี่ยนสถานะเป็น checked_in → Trigger ประทับ `checked_in_at` และตั้งห้องเป็น `occupied`

**ข) ลูกค้าเห็นว่าสัตว์ถูกส่งโรงพยาบาล**
1. admin เพิ่มแถวใน `medical_records` (หน้า จัดการข้อมูล) ผูกกับการจองของลูกค้า
2. ลูกค้าเปิด "การจองของฉัน" → `bookings.js` ขอ `bookings` พร้อม `medical_records` **โดยไม่กรองเอง**
3. Policy `medical_owner_select` ส่งมาเฉพาะแถวที่การจองเป็นของลูกค้าคนนี้ → ลูกค้าคนอื่นได้ผลว่าง

**ค) ถาม Chat "ลูกค้าคนไหนใช้จ่ายมากที่สุด"**
`chat.js` → Edge Function → Gemini เลือก `top_customers(limit=1)` → RPC รันบน `v_customer_spending` → ได้ เบญจมาศ สายทอง 69,187 บาท → Gemini เรียบเรียงคำตอบ → เว็บแสดงคำตอบ + ตารางหลักฐาน

---

## 8. คำถามที่อาจารย์น่าจะถาม

**ฐานข้อมูลทั่วไป**
- *ทำไมแยก customers / staffs ออกจาก users?* — users เก็บข้อมูลบุคคลของทุกบทบาท ส่วนข้อมูลเฉพาะบทบาทแยกเป็นตาราง 1:1 จะได้ไม่มีคอลัมน์ว่าง และ users เป็นตารางกลางที่รวมงานของ 3 คน
- *กันจองซ้อนยังไง ถ้าสองคนกดพร้อมกัน?* — `EXCLUDE USING gist (room_id WITH =, daterange(start_date, end_date, '[]') WITH &&) WHERE (status <> 'cancelled')` ฐานข้อมูลให้ผ่านได้รายการเดียว `'[]'` = นับวันเข้าและวันออกด้วย
- *RLS คืออะไร ต่างจากเช็กในหน้าเว็บยังไง?* — กฎว่าใครเห็นแถวไหน บังคับในฐานข้อมูล ทุกคำสั่ง SELECT/INSERT/UPDATE/DELETE ถูกกรอง แม้เรียก API ตรง
- *SECURITY DEFINER กับ INVOKER ต่างกันยังไง?* — DEFINER ทำงานด้วยสิทธิ์เจ้าของฟังก์ชัน (ข้าม RLS) จึงต้องตรวจตัวตนเองข้างใน เช่น `book_room` · INVOKER ใช้สิทธิ์ผู้เรียก (Tool ของ Chat)
- *ทำไม View ต้อง security_invoker?* — ถ้าไม่ตั้ง View จะใช้สิทธิ์เจ้าของ View ลูกค้าอาจเห็นข้อมูลของทุกคนผ่าน View
- *Trigger ใช้ทำอะไร?* — 4 ตัวในหัวข้อ 5 ตัวอย่างที่ชัดที่สุดคือสมัครแล้วสร้างโปรไฟล์อัตโนมัติ
- *ถ้าลบลูกค้าที่มีการจองอยู่จะเกิดอะไร?* — ลบไม่ได้ FK ของ bookings ป้องกันไว้ (error 23503) · FK ส่วนใหญ่ไม่ให้ลบแถวที่ถูกอ้างอิง ยกเว้นที่ตั้งไว้: `ON DELETE CASCADE` (users → customers/staffs, customers → pets, orders → order_items ลบตามไปด้วย) และ `ON DELETE SET NULL` (orders.booking_id, chat_logs.user_id, users.auth_id เปลี่ยนเป็นค่าว่าง)
- *ทำไมตารางอ้างอิง (staffs 5 แถว, vet_hospitals 8 แถว) ไม่ถึง 30?* — เป็นตาราง lookup ไม่ใช่ตารางธุรกรรม ตารางหลักทุกตารางเกิน 30 แถว

**Normalization**
- *1NF / 2NF / 3NF คืออะไร?* — 1NF ทุกช่องเป็นค่าเดียว ไม่มีกลุ่มซ้ำ · 2NF ไม่มีคอลัมน์ที่ขึ้นกับคีย์ผสมแค่บางส่วน · 3NF ไม่มีคอลัมน์ที่ขึ้นกับคีย์ผ่านคอลัมน์อื่น (Transitive)
- *ทำไม order_items มี unit_price ทั้งที่ products มี price?* — เก็บราคา ณ วันขาย ราคาสินค้าเปลี่ยนได้ แต่ใบเสร็จเก่าต้องไม่เปลี่ยน ขึ้นกับ (order, product) จึงไม่ผิด 2NF
- *ทำไม medical_records อ้าง bookings ไม่ใช่ pets?* — ต้องรู้ว่าป่วยระหว่างการเข้าพักครั้งไหน และทำให้ RLS ตรวจเจ้าของได้จาก bookings

**เว็บ / Chat**
- *ทำไมใส่ Supabase key ไว้ในหน้าเว็บได้?* — เป็น Publishable key ออกแบบมาให้เปิดเผย สิทธิ์จริงมาจาก RLS · secret / service_role ไม่อยู่ในเว็บเลย
- *API key ของ Gemini อยู่ไหน?* — Supabase Secrets เรียกใช้ใน Edge Function เท่านั้น
- *Chat มั่นใจได้ยังไงว่าไม่เดา?* — System Prompt บังคับให้ตอบจากผล Tool เท่านั้น และทุกคำตอบแสดง Tool + ตารางผลลัพธ์เป็นหลักฐาน
- *ถ้าพิมพ์ DROP TABLE ใน Chat?* — ถูกปฏิเสธที่ Edge Function ก่อนถึง LLM และถึงหลุดไป Tool ทุกตัวก็อ่านอย่างเดียว + RLS
- *แก้ title ใน index.html แล้วหน้า admin เปลี่ยนด้วยไหม?* — ไม่เปลี่ยน แต่ละไฟล์ html มี `<title>` ของตัวเอง
- *ทำไมหน้าแรกเห็นราคาห้องได้ทั้งที่ยังไม่ล็อกอิน?* — ราคาบนหน้าแรกเขียนไว้ใน home.js เพราะ RLS ไม่ให้คนที่ยังไม่ล็อกอินอ่าน rooms

**แก้ SQL สด (ตัวอย่างที่น่าจะโดน)**
- เอาเฉพาะแมว → เพิ่ม `AND p.type = 'cat'`
- นับต่อประเภทห้อง → `SELECT r.room_type, COUNT(*) … GROUP BY r.room_type`
- แยกตามเดือน → `date_trunc('month', order_date)` ใน SELECT แล้ว `GROUP BY`
- เฉพาะกลุ่มที่มีมากกว่า 5 → `HAVING COUNT(*) > 5`

---

## 9. ศัพท์ที่ต้องรู้

| คำ | ความหมายสั้นๆ |
|---|---|
| Supabase | บริการฐานข้อมูล PostgreSQL + ระบบล็อกอิน + API + Edge Function |
| RLS | Row Level Security กฎว่าใครเห็น/แก้แถวไหน บังคับในฐานข้อมูล |
| RPC | เรียกฟังก์ชันใน PostgreSQL จากเว็บ (`sb.rpc("book_room", …)`) |
| Trigger | โค้ดที่ฐานข้อมูลรันเองเมื่อมี INSERT/UPDATE |
| View | คำสั่ง SELECT ที่ตั้งชื่อเก็บไว้ เรียกเหมือนตาราง |
| EXCLUDE constraint | ห้ามสองแถวมีค่าที่ "ชนกัน" ตามเงื่อนไข (ห้องเดียวกัน + ช่วงวันทับกัน) |
| JWT | โทเคนที่บอกว่าผู้ใช้คือใคร ได้หลังล็อกอิน ส่งไปกับทุกคำขอ |
| Publishable key | key สาธารณะของโปรเจกต์ ใส่ในเว็บได้ |
| service_role / secret key | key ที่ข้าม RLS ได้ **ห้ามอยู่ในเว็บ** |
| Edge Function | โค้ดฝั่ง server ของ Supabase (Deno) ใช้เก็บความลับ เช่น API key ของ LLM |
| Function Calling | LLM ตอบว่าจะเรียกฟังก์ชันไหนด้วยพารามิเตอร์อะไร แล้วโปรแกรมเราเป็นคนเรียก |

---

## 10. ไฟล์ในโฟลเดอร์ docs/

| ไฟล์ | คืออะไร |
|---|---|
| `AIE313_Report_PawHouse.docx` | รายงานตาม Template อาจารย์ (ยังต้องเติม ชื่อ-รหัส, ภาพหน้าจอ, ผลทดสอบจริง) |
| `PawHouse_Dataset.zip` | Dataset: CSV ของ 14 ตาราง + 8 View |
| `PROJECT_GUIDE.md` | ไฟล์นี้ |
| `PawHouse_Project_Guide.pdf` | ไฟล์นี้ในรูปแบบ PDF ไว้อ่าน/พิมพ์ |
| `PawHouse_QA.pdf` | ชุดคำถามเตรียมนำเสนอ: คำถามเดโม Chat, ตัวเลขที่ควรจำ, คำถามส่วนกลุ่มและรายคนพร้อมคำตอบ, สูตรแก้ SQL สด |
| `report-tools/` | เครื่องมือสร้างรายงานและ Dataset ใหม่ (ดู README ในโฟลเดอร์) |

สไลด์นำเสนออยู่บน claude.ai (ไม่ได้อยู่ใน repo): https://claude.ai/artifact/8U9xA2nsLgcGW9QMFewVX2
