# PawHouse & Stay

ระบบร้านค้าอุปกรณ์สัตว์เลี้ยง + รับฝากสัตว์เลี้ยง (จองห้องออนไลน์) + โรงพยาบาลสัตว์ Partner
โปรเจกต์วิชา AIE313 Database System · Supabase (PostgreSQL + Auth + Edge Function) · HTML/JavaScript · Vercel

## 1. ภาพรวม

| ส่วน | ทำอะไร |
|---|---|
| **หน้าลูกค้า** `index.html` | สมัคร/เข้าสู่ระบบ, จัดการสัตว์เลี้ยงของตัวเอง (หลายตัวได้), ดูสถานะห้องว่างตามวันที่, จองห้องออนไลน์, ดู/ยกเลิกการจอง |
| **หน้าหลังบ้าน** `admin.html` | เข้าสู่ระบบที่หน้าเดียวกับลูกค้า → บัญชี admin ถูกพามาหน้านี้อัตโนมัติ → Dashboard, จัดการข้อมูล (CRUD), รายงาน (Views), จัดการผู้ใช้, ตั้งค่า, Chat ถามข้อมูล |
| **ฐานข้อมูล** `sql/` | 13 ตาราง + RLS + Views + RPC + ข้อมูลจำลอง ม.ค. 2025 – 13 พ.ย. 2026 (เวลาไทย +07) |
| **Chat** `supabase/functions/chat` | Edge Function: Gemini + Tool Calling อ่านข้อมูลผ่าน View/RPC (ไม่ใช้ service_role) |

```
web/                       เว็บ (HTML + JS ล้วน ไม่ต้อง build) ← Deploy โฟลเดอร์นี้บน Vercel
  index.html · css/customer.css            หน้าลูกค้า (แปลนห้องพักแสดงสถานะห้อง)
  admin.html · css/style.css               หน้าหลังบ้าน
  js/config.js                             ADMIN_EMAILS + (ไม่บังคับ) SUPABASE_URL / SUPABASE_KEY  ← แก้ก่อน deploy
  js/connect.js · auth-ui.js · utils.js · art.js   ใช้ร่วมสองหน้า (เชื่อม Supabase, ฟอร์ม login/register, ตัวช่วย, ภาพ SVG)
  js/customer/                             app · rooms (สถานะห้อง+จอง) · bookings · pets
  js/admin-app.js · settings.js · admin.js · crud.js · views.js · dashboard.js · chat.js
supabase/functions/chat/index.ts           Edge Function ของ Chat
sql/                                       01_schema · 02_seed · 03_views · 04_chat_functions · 05_admin · analysis_queries
```

## 2. ติดตั้ง (ทำตามลำดับ)

### 2.1 ฐานข้อมูล — Supabase → SQL Editor
รันทีละไฟล์ตามลำดับ: `01_schema.sql` → `02_seed.sql` → `03_views.sql` → `04_chat_functions.sql` → `05_admin.sql`

| ไฟล์ | เนื้อหา |
|---|---|
| `01_schema` | ตาราง, EXCLUDE constraint กันจองห้องซ้อนวัน, RLS, **เขตเวลาไทย**, กติกาสัตว์หลายตัว, ประทับเวลาเช็กอิน/เช็กเอาต์, trigger เปลี่ยนสถานะห้องตามการจอง |
| `02_seed` | ข้อมูลจำลอง: ลูกค้า 32 คน, สัตว์เลี้ยง 62 ตัว (หลายคนมี 2–4 ตัว และฝากพร้อมกัน เวลาเช็กอินห่างกันไม่กี่นาที), การจอง 170, ออเดอร์ 180, เคสรักษา 70 |
| `03_views` | 8 Views สำหรับรายงาน/Dashboard/Chat (รายเดือนคิดตามเวลาไทย) |
| `04_chat_functions` | RPC ของ Chat (`search_products`, `sales_by_category`, `top_customers`) + RPC จองห้อง (`rooms_availability`, `book_room`, `cancel_my_booking`) |
| `05_admin` | ตาราง `admin_emails`, กติกาการได้เป็น admin, `admin_set_role` |
| `analysis_queries` | คิวรีวิเคราะห์ข้อมูล 16 ข้อ (ใช้ในรายงาน) |

ตั้งอีเมลผู้ดูแล (สมัครก่อนหรือหลังก็ได้ ถ้ายืนยันอีเมลแล้วจะเลื่อนเป็น admin ให้ทันที):
```sql
INSERT INTO admin_emails (email) VALUES ('อีเมลของคุณ@gmail.com');
```
และใส่อีเมลเดียวกันใน `web/js/config.js` → `ADMIN_EMAILS`

**เคยรันชุดเก่าไปแล้ว?** ล้างแล้วรัน 01→05 ใหม่ทั้งหมด (ใช้กับฐานข้อมูลทดสอบเท่านั้น ข้อมูลในตารางจะหาย) โดยรันก่อน:
```sql
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL ON SCHEMA public TO postgres, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgres, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres, service_role;
```
บัญชีที่สมัครไว้ใน Supabase Auth ไม่หาย — ท้ายไฟล์ `05_admin.sql` สร้างโปรไฟล์ให้บัญชีเหล่านั้นและเลื่อนเป็น admin ตามกติกาให้เอง

### 2.2 ตั้งค่า Auth — Supabase → Authentication
- **Sign In / Providers → Email → เปิด "Confirm email"** (จำเป็น — ถ้าปิด ใครสมัครด้วยอีเมลผู้ดูแลก็ได้เป็น admin ทันทีโดยไม่ต้องยืนยันว่าเป็นเจ้าของอีเมล)
- **URL Configuration** → ใส่ลิงก์เว็บ (เช่น `https://ชื่อโปรเจกต์.vercel.app`) เป็น **Site URL** และเพิ่มใน **Redirect URLs** (ทดสอบในเครื่องเพิ่ม `http://localhost:3000`)

### 2.3 Chat — Edge Function
1. สร้าง Gemini API key ที่ <https://aistudio.google.com/apikey> — เก็บเป็น Secret ของ Function เท่านั้น **ห้ามใส่ในเว็บ ไฟล์ใน repo หรือแชท**
2. ติดตั้ง Supabase CLI แล้วรัน:
```bash
supabase login
supabase link --project-ref <Project ID>
supabase secrets set GEMINI_API_KEY=<key ของคุณ> PUBLISHABLE_KEY=sb_publishable_xxx
supabase functions deploy chat --no-verify-jwt
```
`--no-verify-jwt` ใช้เพราะ Function ตรวจ JWT เองด้วย `auth.getUser()` โมเดลเริ่มต้น `gemini-3.6-flash` สำรองด้วย `gemini-3.5-flash` → `gemini-3-flash-preview` → `gemini-3.1-flash-lite` → `gemini-3.5-flash-lite` → `gemini-flash-lite-latest` ถ้าตัวไหนไม่ว่างจะสลับทันที รอรวมไม่เกิน 50 วินาที (เปลี่ยนด้วย secret `GEMINI_MODEL` และ `GEMINI_FALLBACK_MODELS`)

### 2.4 เชื่อมเว็บกับ Supabase
เว็บต้องรู้ Project URL + **Publishable key** (`sb_publishable_...`) — ค่าสาธารณะ ใส่ในเว็บได้ แต่ **ห้ามใส่ Secret key / service_role** (ระบบปฏิเสธให้)
- **ทางที่ 1 (ให้ลูกค้าทุกเครื่องใช้ได้ — แนะนำ):** ใส่ `SUPABASE_URL` และ `SUPABASE_KEY` ใน `web/js/config.js` แล้ว deploy
- **ทางที่ 2:** (เมื่อ `config.js` ว่าง) เปิด `admin.html` → กรอก URL + key ในฟอร์ม "เชื่อมต่อ" (จำไว้ในเบราว์เซอร์เครื่องนั้นเท่านั้น) แล้วที่เมนู "⚙️ ตั้งค่า" กด **ดาวน์โหลด config.js** นำไปวางทับ `web/js/config.js` ก่อน deploy

### 2.5 Deploy บน Vercel
1. Push โปรเจกต์ขึ้น GitHub (มี `.gitignore` กัน `.env` แล้ว)
2. vercel.com → Add New → Project → เลือก repo
3. Framework Preset = **Other**, Root Directory = **web**, ไม่ต้องใส่ Build Command → Deploy
4. นำลิงก์ที่ได้ไปใส่ใน Supabase URL Configuration (ข้อ 2.2)
5. ทุกคนเข้าสู่ระบบที่ `https://<โดเมน>/` — บัญชี admin ถูกพาไป `admin.html` เอง

ทดสอบในเครื่อง: เข้าโฟลเดอร์ `web` แล้วรัน `python -m http.server 3000` เปิด <http://localhost:3000> (ต้องเปิดผ่าน http ลิงก์ยืนยันอีเมลจึงใช้ได้)

## 3. วิธีใช้งาน

### หน้าลูกค้า (`index.html`)
1. สมัครสมาชิก → กดลิงก์ยืนยันในอีเมล (มีปุ่มส่งซ้ำ) → เข้าสู่ระบบ
2. **สัตว์เลี้ยงของฉัน** — เพิ่มได้หลายตัว (สุนัข/แมว/กระต่าย/นก/แฮมสเตอร์/อื่น ๆ)
3. **ห้องพักและการจอง** — เลือกสัตว์ + วันที่เข้าพัก/ออก ระบบแสดง *แปลนห้องพัก* แยกปีกสุนัข/แมว/สัตว์เล็ก ว่าห้องไหน **ว่าง / ถูกจองในช่วงนี้ (ลายแรเงา) / ปิดปรับปรุง** พร้อมตัวนับสถานะ แตะห้องที่ว่างเพื่อดูรายละเอียดแล้วจอง (เห็นราคาประมาณก่อนยืนยัน) ถ้ามีสัตว์หลายตัว จองตัวแรกเสร็จระบบเลือกตัวถัดไปให้ในช่วงวันเดียวกัน
4. การจองใหม่เป็น **รอยืนยัน (pending)** → พนักงานยืนยัน → เช็กอิน/เช็กเอาต์ ลูกค้ายกเลิกเองได้ก่อนเช็กอินที่ **การจองของฉัน** (ดูเวลาเช็กอิน/เช็กเอาต์จริงได้ที่นี่)

### หน้าหลังบ้าน (`admin.html`)
1. **สมัคร / เข้าสู่ระบบที่ `index.html`** (หน้าเดียวกับลูกค้า) — พิมพ์อีเมลที่อยู่ใน `ADMIN_EMAILS` จะขึ้นข้อความว่าจะไปหน้าหลังบ้าน
2. หลังเข้าสู่ระบบ ถ้า **role ในฐานข้อมูลเป็น `admin`** ระบบพาไป `admin.html` เอง (ตัดสินจาก role ไม่ใช่จาก `config.js`)
3. เปิด `admin.html` ตรงๆ โดยยังไม่เข้าสู่ระบบ → ถูกส่งกลับไป `index.html` · ถ้า `config.js` ยังไม่มี URL/key จะขึ้นฟอร์มเชื่อมต่อก่อน
4. **ได้สิทธิ์ admin** เมื่อยืนยันอีเมลแล้ว และอีเมลอยู่ใน `admin_emails` (ถ้าตารางว่าง = โหมดเริ่มต้น คนแรกที่ยืนยันอีเมลเป็น admin) บัญชีอื่นขึ้น "ไม่มีสิทธิ์เข้าหลังบ้าน"
5. เมนู: Dashboard · จัดการข้อมูล (CRUD 9 ตาราง) · รายงาน (Views) · จัดการผู้ใช้ (เปลี่ยน role ต้องเหลือ admin ≥ 1 คน) · ตั้งค่า (ดู URL, ดาวน์โหลด `config.js`, จัดการ `admin_emails`) · Chat

## 4. ความปลอดภัยและกติกาในฐานข้อมูล

- `ADMIN_EMAILS` ในหน้าเว็บใช้แค่แสดงข้อความ (ใครเปิด `config.js` ก็เห็นรายชื่อ) ความปลอดภัยจริงมาจาก 3 ชั้น: **Confirm email ของ Supabase + ตาราง `admin_emails` + RLS / `admin_set_role` ที่ตรวจ role ฝั่งฐานข้อมูล**
- ลูกค้า **ไม่ INSERT ตาราง `bookings` ตรงๆ** — ต้องผ่าน `book_room()` ที่ตรวจ: เจ้าของสัตว์, วันที่ (ไม่ย้อนหลัง, ≤ 60 คืน), ห้องไม่ปิดปรับปรุง, กลุ่มสัตว์ตรงกับห้อง (`rooms.pet_group`: dog/cat/small), จองรอยืนยันค้างไม่เกิน 5 รายการ, สัตว์ตัวเดียวกันไม่จองทับช่วงกัน
- EXCLUDE constraint `excl_bookings_no_overlap` กันห้องเดียวกันถูกจองซ้อนวัน แม้กดพร้อมกัน
- `rooms_availability()` คืนเฉพาะ ว่าง/ไม่ว่าง ไม่เปิดเผยข้อมูลลูกค้าคนอื่น
- ลูกค้าหนึ่งคนมีสัตว์ได้ไม่เกิน 10 ตัว และชื่อสัตว์ไม่ซ้ำกันภายในลูกค้าคนเดียว
- `bookings.checked_in_at` / `checked_out_at` ถูกประทับเวลาให้เองเมื่อสถานะเปลี่ยน สถานะห้อง (`rooms.status`) เปลี่ยนตามการเช็กอิน/เช็กเอาต์/ยกเลิก
- เวลาทั้งหมดเก็บเป็น `timestamptz` และตั้งเขตเวลาฐานข้อมูลเป็น `Asia/Bangkok`

## 5. Chat ทำงานอย่างไร

```
Chat UI --(JWT ผู้ใช้)--> Edge Function --> Gemini <--> Tool --> Supabase (View / RPC, RLS ของผู้ใช้)
                                        \--> บันทึก chat_logs
คำตอบ = ข้อความ + หลักฐาน (ชื่อ Tool, พารามิเตอร์, จำนวนแถว, ตารางผลลัพธ์)
```
| Tool | ทำอะไร | แหล่งข้อมูล |
|---|---|---|
| `search_products(keyword, min_price, max_price)` | ค้นหาสินค้า | RPC `search_products` |
| `sales_by_category()` | ยอดขายรวมแยกหมวด | RPC → `v_product_sales` |
| `top_customers(limit)` | ลูกค้าใช้จ่ายสูงสุด | RPC → `v_customer_spending` |
| `query_view(view, filters, order_by, limit)` | อ่านข้อมูลจาก View | 8 Views ใน whitelist |

มาตรการ: ไม่มี key ในหน้าเว็บ · ไม่ใช้ service_role (RLS ทำงานเต็ม) · Tool อ่านอย่างเดียว · whitelist View · LIMIT ≤ 50 แถว · ปฏิเสธคำสั่ง DELETE/DROP/UPDATE และบันทึก `is_blocked`

## 6. แก้ปัญหาที่พบบ่อย

| อาการ | สาเหตุ / วิธีแก้ |
|---|---|
| หน้าลูกค้าขึ้น "ระบบจองออนไลน์ยังไม่เปิดให้บริการ" | ยังไม่ได้เชื่อม Supabase — ทำข้อ 2.4 (ทางที่ 1 ให้ลูกค้าทุกเครื่องใช้ได้) |
| Chat ขึ้น "Failed to send a request to the Edge Function" | ยังไม่ได้ deploy Function หรือโปรเจกต์ไม่ตรง — รัน `supabase functions deploy chat --no-verify-jwt` แล้วดู Logs ที่ Supabase → Edge Functions → chat |
| Chat ขึ้น "ยังตั้งค่า Secret ไม่ครบ" | ตั้ง `GEMINI_API_KEY` และ `PUBLISHABLE_KEY` ด้วย `supabase secrets set` |
| กดลิงก์ยืนยันอีเมลแล้วเข้าเว็บไม่ได้ | Site URL / Redirect URLs ใน Supabase ไม่ตรงกับโดเมนที่ใช้ (ข้อ 2.2) |
| รายชื่อผู้ใช้ยังเป็น `petcare.example` | ยังเป็นข้อมูลชุดเก่า — ล้างและรัน 01→05 ใหม่ (ข้อ 2.1) |
| ขึ้น `permission denied for table ...` | สิทธิ์ระดับตารางหาย (มักเกิดหลังล้าง schema) — รัน `05_admin.sql` ซ้ำ |
| อีเมลผู้ดูแลเข้าสู่ระบบแล้วไม่ไปหน้าหลังบ้าน | role ในตาราง `users` ยังไม่ใช่ `admin` — ตรวจว่าอีเมลอยู่ในตาราง `admin_emails` และกดยืนยันอีเมลแล้ว |

## 7. ข้อจำกัดที่ทราบ
- บัญชีใน seed (ลูกค้า/พนักงานสมมติ) ไม่มีรหัสผ่าน ล็อกอินไม่ได้ — ใช้บัญชีที่สมัครเองสำหรับสาธิต
- ผู้ใช้ role `customer` เห็นข้อมูลเฉพาะของตัวเอง (RLS) ส่วนข้อมูลภาพรวมเห็นได้เฉพาะ staff/admin
- RLS ยังให้ลูกค้า INSERT `order_items` ด้วยราคาที่กำหนดเองได้ — ใช้งานจริงควรย้ายการสั่งซื้อไปทำผ่าน RPC
- `admin.html` อนุญาตเฉพาะ role `admin` (พนักงาน staff ยังไม่มีหน้าของตัวเอง)
- ห้องที่สถานะ `occupied` แต่ช่วงวันที่ของการเช็กอินหมดแล้ว จะยังนับว่าว่างในช่วงวันที่ที่เลือก เพราะระบบตรวจจากช่วงวันที่ของการจองเป็นหลัก
