# สร้างรายงาน PawHouse & Stay จาก Template ของอาจารย์ (ใช้สไตล์เดิมของ Template)
# ใช้: pip install python-docx  แล้ว  python build_report.py ../AIE313_Report_PawHouse.docx
# อ่าน: AIE313_Template.docx, results.json (จาก run_sql.mjs) และรูปใน figs/ ที่อยู่โฟลเดอร์เดียวกับไฟล์นี้
import sys, json, copy, os
HERE = os.path.dirname(os.path.abspath(__file__))
import docx
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

TEMPLATE = os.path.join(HERE, "AIE313_Template.docx")
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "AIE313_Report_PawHouse.docx")
FIG = os.path.join(HERE, "figs")
R = json.load(open(os.path.join(HERE, "results.json"), encoding="utf-8"))
Q = {q["head"].split(" ")[0] + ("b" if "(2/2)" in q["head"] else ""): q for q in R["queries"]}

doc = docx.Document(TEMPLATE)
P0 = doc.paragraphs
BODY = "Abstract Thai"
NUMPR = copy.deepcopy(P0[23]._p.pPr.find(qn("w:numPr")))      # bullet ของ Template (หัวข้อ 3 ขอบเขต)

def clear(p):
    for r in list(p.runs): r._r.getparent().remove(r._r)

def set_text(p, parts):
    clear(p)
    for t, b in parts:
        r = p.add_run(t); r.bold = b if b else None

# ---------- ส่วนหัว ----------
set_text(P0[1], [("PawHouse & Stay: ระบบจัดการข้อมูลร้านอุปกรณ์สัตว์เลี้ยง รับฝากสัตว์เลี้ยง และโรงพยาบาลสัตว์ Partner พร้อม AI Chat สอบถามข้อมูลบน Supabase", None)])
set_text(P0[2], [("Title: PawHouse & Stay — Pet Supply, Pet Boarding and Partner Veterinary Information Management System with AI Chat on Supabase", None)])
AUTH = [
    ("[ชื่อ-นามสกุล ของพอล] รหัส [67xxxxxxxx]", " — ฐานข้อมูลส่วนฝากเลี้ยงและจองห้อง (customers, pets, rooms, bookings) / ออกแบบฐานข้อมูลหลัก RLS Trigger และฟังก์ชันจองห้อง"),
    ("[ชื่อ-นามสกุล ของเซนส์] รหัส [67xxxxxxxx]", " — ฐานข้อมูลส่วนร้านค้าและ Chat (products, orders, order_items, chat_logs) / Frontend, Backend และระบบ Chat"),
    ("[ชื่อ-นามสกุล ของเอก] รหัส [67xxxxxxxx]", " — ฐานข้อมูลส่วนดูแลและโรงพยาบาล (staffs, vet_hospitals, medical_records, care_logs) / Dashboard และ Deploy บน Vercel"),
]
for p, (a, b) in zip(P0[5:8], AUTH): set_text(p, [(a, False), (b, False)])
set_text(P0[9], [("ลิงก์ระบบ:", True), (" https://mini-project-aie313.vercel.app    ", None), ("Source Code:", True), (" https://github.com/yanakornyodu-glitch/mini-project-aie313", None)])
for p in P0[10:]: p._p.getparent().remove(p._p)
P0[8]._p.getparent().remove(P0[8]._p)

# ---------- ตัวช่วย ----------
def para(text="", bold=False, align=None, style=BODY, size=None):
    p = doc.add_paragraph(style=style)
    if text:
        add_rich(p, text, bold, size)
    if align: p.alignment = align
    return p

def add_rich(p, text, bold=False, size=None):
    # **ตัวหนา** แบบง่าย
    parts = text.split("**")
    for i, t in enumerate(parts):
        if not t: continue
        r = p.add_run(t)
        if bold or i % 2 == 1: r.bold = True
        if size: r.font.size = Pt(size)

def head(text):
    para()
    return para(text, bold=True)

def sub(text):
    return para(text, bold=True)

def bullet(text):
    p = para(text)
    p._p.get_or_add_pPr().append(copy.deepcopy(NUMPR))
    return p

def placeholder(text):
    p = para()
    r = p.add_run("[" + text + "]")
    r.font.highlight_color = 7   # เหลือง
    r.italic = True
    return p

FIGN = [0]
def figure(name, caption, width=16):
    p = para(align=WD_ALIGN_PARAGRAPH.CENTER)
    p.paragraph_format.first_line_indent = Cm(0)
    p.add_run().add_picture(os.path.join(FIG, name), width=Cm(width))
    FIGN[0] += 1
    c = para(f"รูปที่ {FIGN[0]} {caption}", align=WD_ALIGN_PARAGRAPH.CENTER)
    c.paragraph_format.first_line_indent = Cm(0)

TABN = [0]
def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    s = OxmlElement("w:shd"); s.set(qn("w:val"), "clear"); s.set(qn("w:color"), "auto"); s.set(qn("w:fill"), hexcolor)
    tcPr.append(s)

def borders(table):
    tblPr = table._tbl.tblPr
    b = OxmlElement("w:tblBorders")
    for e in ("top", "left", "bottom", "right", "insideH", "insideV"):
        x = OxmlElement(f"w:{e}"); x.set(qn("w:val"), "single"); x.set(qn("w:sz"), "4"); x.set(qn("w:space"), "0"); x.set(qn("w:color"), "8A93A8")
        b.append(x)
    tblPr.append(b)

def cell_text(cell, text, bold=False, size=12, mono=False):
    p = cell.paragraphs[0]
    p.style = doc.styles[BODY]
    pf = p.paragraph_format; pf.first_line_indent = Cm(0); pf.space_before = Pt(0); pf.space_after = Pt(0)
    add_rich(p, str(text), bold, size)
    if mono:
        for r in p.runs: mono_run(r, 9)

def table(headers, rows, widths, caption=None, size=12):
    if caption:
        TABN[0] += 1
        c = para(f"ตารางที่ {TABN[0]} {caption}", bold=True)
        c.paragraph_format.first_line_indent = Cm(0)
        c.paragraph_format.keep_with_next = True
    t = doc.add_table(rows=1 + len(rows), cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    borders(t)
    for i, h in enumerate(headers):
        cell_text(t.rows[0].cells[i], h, True, size); shade(t.rows[0].cells[i], "E1E7FB")
    for r, row in enumerate(rows, 1):
        for i, v in enumerate(row):
            cell_text(t.rows[r].cells[i], v, False, size)
    for row in t.rows:
        for i, w in enumerate(widths): row.cells[i].width = Cm(w)
    para()
    return t

def mono_run(r, size=9):
    r.font.name = "Courier New"; r.font.size = Pt(size)
    rPr = r._r.get_or_add_rPr(); f = rPr.find(qn("w:rFonts"))
    if f is None: f = OxmlElement("w:rFonts"); rPr.insert(0, f)
    for a in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"): f.set(qn(a), "Courier New")

def code(sql):
    t = doc.add_table(rows=1, cols=1); borders(t); t.alignment = WD_TABLE_ALIGNMENT.CENTER
    c = t.rows[0].cells[0]; shade(c, "F3F5FB"); c.width = Cm(16)
    p = c.paragraphs[0]; p.style = doc.styles[BODY]
    p.paragraph_format.first_line_indent = Cm(0); p.paragraph_format.space_after = Pt(0)
    lines = sql.strip("\n").split("\n")
    for i, ln in enumerate(lines):
        r = p.add_run(ln); mono_run(r)
        if i < len(lines) - 1: r.add_break()
    para()

def fmt(v):
    if v is None: return "NULL"
    if isinstance(v, bool): return "true" if v else "false"
    s = str(v)
    if len(s) >= 20 and s[4] == "-" and "T" in s: return s[:10]
    return s

# =====================================================================
head("1. ที่มาและปัญหา")
para("การฝากสัตว์เลี้ยงไว้กับร้านรับฝากในปัจจุบันยังพึ่งการโทรสอบถามห้องว่างและจดการจองลงสมุด ทำให้เกิดปัญหาห้องเดียวกันถูกรับจองซ้อนในช่วงวันเดียวกัน เจ้าของสัตว์ไม่รู้ว่าระหว่างฝาก สัตว์ของตนกินอาหาร มีอาการผิดปกติ หรือถูกส่งไปโรงพยาบาลหรือไม่ นอกจากนี้ร้านที่ทำทั้งธุรกิจรับฝาก ขายอุปกรณ์สัตว์เลี้ยง และประสานงานกับโรงพยาบาลสัตว์ มักเก็บข้อมูลแต่ละส่วนแยกกัน ทำให้สรุปรายได้หรือหาลูกค้าประจำได้ยาก")
para("โครงงานนี้จึงพัฒนาระบบ PawHouse & Stay ที่รวมข้อมูลห้องพัก การจอง ร้านค้า และประวัติการรักษาไว้ในฐานข้อมูลเชิงสัมพันธ์เดียวบน Supabase (PostgreSQL) ในรูปแบบ Web Application ให้ลูกค้าเลือกห้องว่างจากแปลนห้องและจองได้เอง โดยให้ฐานข้อมูลเป็นผู้บังคับกฎสำคัญ เช่น การกันจองซ้อนและสิทธิ์การเห็นข้อมูล พร้อมระบบ AI Chat ที่ให้ผู้ดูแลสอบถามข้อมูลด้วยภาษาไทยหรืออังกฤษ")

head("2. วัตถุประสงค์")
bullet("เพื่อออกแบบและสร้างฐานข้อมูลเชิงสัมพันธ์สำหรับจัดเก็บข้อมูลห้องพัก การจอง สัตว์เลี้ยง ร้านค้า และการรักษาที่โรงพยาบาลสัตว์ Partner")
bullet("เพื่อพัฒนา Web Application ที่เพิ่ม/แก้ไข/ลบ และแสดงผลข้อมูลจาก View ได้")
bullet("เพื่อวิเคราะห์ข้อมูลด้วยภาษา SQL (Join, Aggregate, Grouping, Statistical/Mathematical Functions)")
bullet("เพื่อพัฒนาระบบ Chat ที่เชื่อมต่อ LLM กับฐานข้อมูล สำหรับสอบถามข้อมูลด้วยภาษาธรรมชาติ")

head("3. ขอบเขตของระบบ")
bullet("ผู้ใช้งาน: ลูกค้า (เจ้าของสัตว์เลี้ยง) และผู้ดูแลระบบ (admin) โดยฐานข้อมูลรองรับบทบาทพนักงาน (staff) สำหรับบันทึกการดูแลและการส่งรักษา")
bullet("ฟังก์ชันฝั่งลูกค้า: หน้าแรก, สมัครสมาชิก/เข้าสู่ระบบ (Supabase Auth พร้อมยืนยันอีเมล), จัดการสัตว์เลี้ยง (ไม่เกิน 10 ตัว), ดูห้องว่างบนแปลนห้องตามช่วงวันที่, จองและยกเลิกการจอง, ดูบันทึกการดูแลและการรักษาของการจองตนเอง")
bullet("ฟังก์ชันฝั่งผู้ดูแล: Dashboard ผลการวิเคราะห์, จัดการข้อมูล (CRUD) 9 ตาราง, แสดงผลจาก View 8 ตัว (ดาวน์โหลด CSV ได้), จัดการสิทธิ์ผู้ใช้, รายชื่อผู้ดูแล และหน้า Chat")
bullet("ข้อมูล: จำลองขึ้นเอง ช่วงมกราคม 2568 – 13 พฤศจิกายน 2569 รวม 1,336 แถว ตารางหลักไม่น้อยกว่า 30 แถว")
bullet("Deploy บน Web Hosting จริง: Vercel (https://mini-project-aie313.vercel.app) และฐานข้อมูล/Edge Function บน Supabase")

head("4. การวิเคราะห์ระบบ (System Analysis)")
para("ระบบมีผู้ใช้หลัก 2 กลุ่ม ลูกค้าใช้หน้าเว็บ index.html เพื่อจัดการสัตว์เลี้ยงและจองห้อง ผู้ดูแลระบบเข้าสู่ระบบที่หน้าเดียวกัน แล้วระบบพาไปหน้า admin.html ตาม role ในฐานข้อมูล ระบบ Chat เรียกใช้ Google Gemini ผ่าน Supabase Edge Function ดังรูปที่ 1")
figure("fig-usecase.png", "Use Case Diagram ของระบบ PawHouse & Stay")
para("ลำดับการจองห้อง (Activity): ลูกค้าเลือกสัตว์เลี้ยงและช่วงวันที่ → เว็บเรียก RPC rooms_availability() เพื่อวาดแปลนห้องว่าง → ลูกค้าแตะห้องและยืนยัน → เว็บเรียก RPC book_room() ซึ่งตรวจว่าสัตว์เป็นของผู้เรียก ห้องไม่ปิดปรับปรุง ชนิดสัตว์ตรงกับปีกของห้อง และไม่จองย้อนหลัง → INSERT ลง bookings สถานะ pending ถ้ามีการจองซ้อน ฐานข้อมูลปฏิเสธด้วย Exclusion Constraint (error 23P01) → ผู้ดูแลยืนยัน เช็กอิน และเช็กเอาต์ โดย Trigger ประทับเวลาและอัปเดตสถานะห้องให้อัตโนมัติ")

head("5. การออกแบบฐานข้อมูล (Database Design)")
sub("5.1 การแปลงความหมายระดับภายนอก/ระดับแนวคิด")
para("ระดับภายนอก (External Level) คือมุมมองข้อมูลของผู้ใช้แต่ละกลุ่ม ซึ่งนำมาแปลงเป็น Entity, Attribute และ Relationship ในระดับแนวคิด (Conceptual Level) ดังตารางที่ 1 และ 2")
table(["กลุ่มผู้ใช้", "ข้อมูลที่ต้องเห็น/จัดการ (External View)", "Entity ที่เกี่ยวข้อง"], [
    ["ลูกค้า", "โปรไฟล์ของตนเอง สัตว์เลี้ยงของตนเอง ห้องว่างตามช่วงวันที่ การจองของตนเอง บันทึกการดูแลและการรักษาระหว่างเข้าพัก", "users, customers, pets, rooms, bookings, care_logs, medical_records, vet_hospitals"],
    ["พนักงาน (staff)", "การจองที่กำลังเข้าพัก บันทึกการดูแลรายวัน การส่งตัวไปโรงพยาบาล", "staffs, bookings, care_logs, medical_records, vet_hospitals"],
    ["ผู้ดูแลระบบ (admin)", "ข้อมูลทุกตาราง ยอดขาย รายได้ห้องพัก สถิติการรักษา สิทธิ์ผู้ใช้ ประวัติ Chat", "ทุก Entity + View 8 ตัว + chat_logs"],
], [3, 8, 5.5], "มุมมองข้อมูลของผู้ใช้แต่ละกลุ่ม")
table(["Relationship", "Cardinality", "ความหมาย"], [
    ["users – customers / users – staffs", "1 : 1", "ผู้ใช้หนึ่งคนมีโปรไฟล์ลูกค้าหรือพนักงานได้หนึ่งรายการ"],
    ["customers – pets", "1 : N", "ลูกค้าหนึ่งคนมีสัตว์เลี้ยงได้หลายตัว (ไม่เกิน 10)"],
    ["customers / pets / rooms – bookings", "1 : N", "การจองหนึ่งครั้ง = ลูกค้า 1 คน สัตว์ 1 ตัว ห้อง 1 ห้อง"],
    ["customers – orders, orders – order_items, products – order_items", "1 : N", "orders กับ products เป็น M : N แตกด้วยตาราง order_items"],
    ["bookings – orders", "1 : N (ไม่บังคับ)", "ใบสั่งซื้อที่ซื้อระหว่างฝากเลี้ยงผูกกับการจอง"],
    ["bookings – care_logs, staffs – care_logs", "1 : N", "บันทึกการดูแลรายวันของการเข้าพักแต่ละครั้ง"],
    ["bookings – medical_records, vet_hospitals – medical_records", "1 : N", "การส่งรักษาระหว่างเข้าพัก ไปยังโรงพยาบาล Partner"],
    ["users – chat_logs", "1 : N", "ประวัติคำถามของผู้ใช้แต่ละคน"],
], [6.5, 3, 7], "ความสัมพันธ์ระหว่าง Entity")

sub("5.2 ER-Diagram")
para("สมาชิกแต่ละคนออกแบบระบบย่อยของตนเอง (รูปที่ 2–4) แล้วรวมเป็นฐานข้อมูลเดียว (รูปที่ 5) โดยใช้ตาราง **users** เป็นตารางกลางที่เชื่อมฐานข้อมูลของสมาชิกทุกคน (customers.user_id และ staffs.user_id) และใช้ **bookings** เป็นจุดที่ระบบร้านค้าและระบบดูแลมาเชื่อมกับระบบฝากเลี้ยง สัญลักษณ์: ขีดคู่ = หนึ่ง, ตีนกา = หลาย")
figure("fig-p-er.png", "ER-Diagram ส่วนของพอล: ระบบฝากเลี้ยงและจองห้อง")
figure("fig-s-er.png", "ER-Diagram ส่วนของเซนส์: ระบบร้านค้าและ Chat")
figure("fig-e-er.png", "ER-Diagram ส่วนของเอก: ระบบดูแลและโรงพยาบาล Partner")
figure("fig-er.png", "ER-Diagram รวมของกลุ่ม 13 ตาราง (น้ำเงิน = พอล, เหลือง = เซนส์, เขียว = เอก, สีเข้ม = ตารางกลาง users)")

sub("5.3 Relational Schema (13 ตาราง + admin_emails)")
para("PK = Primary Key, FK = Foreign Key → ตารางที่อ้างอิง")
SCHEMA = [
    ("ร่วมกัน", "users", "user_id PK, auth_id UNIQUE → auth.users, full_name, email UNIQUE, phone, role, created_at", "role ∈ customer/staff/admin; phone ขึ้นต้น 0 ยาว 9–10 หลัก"),
    ("พอล", "customers", "customer_id PK, user_id FK UNIQUE → users, address, emergency_contact", "ลบ users แล้วลบตาม (CASCADE)"),
    ("พอล", "pets", "pet_id PK, customer_id FK → customers, name, type, breed, age", "type ∈ dog/cat/rabbit/bird/hamster/other; age 0–40; ชื่อไม่ซ้ำในลูกค้าเดียว; ไม่เกิน 10 ตัว (Trigger)"),
    ("พอล", "rooms", "room_id PK, room_number UNIQUE, room_type, price_per_night, status, pet_group", "ราคา > 0; status ∈ available/occupied/maintenance; pet_group ∈ dog/cat/small"),
    ("พอล", "bookings", "booking_id PK, customer_id FK, pet_id FK, room_id FK, start_date, end_date, status, created_at, checked_in_at, checked_out_at", "end_date ≥ start_date; EXCLUDE ห้องเดียวกันช่วงวันซ้อนกัน (ไม่นับ cancelled)"),
    ("เซนส์", "products", "product_id PK, name, category, price, stock_qty", "price ≥ 0; stock_qty ≥ 0"),
    ("เซนส์", "orders", "order_id PK, customer_id FK → customers, booking_id FK → bookings (NULL ได้), order_date, total_amount", "total_amount ≥ 0"),
    ("เซนส์", "order_items", "item_id PK, order_id FK → orders, product_id FK → products, quantity, unit_price", "quantity > 0; UNIQUE (order_id, product_id)"),
    ("เซนส์", "chat_logs", "chat_id PK, user_id FK → users, question, answer, tool_or_sql, row_count, is_blocked, created_at", "เก็บหลักฐาน Tool/SQL และคำถามที่ถูกปฏิเสธ"),
    ("เอก", "staffs", "staff_id PK, user_id FK UNIQUE → users, position, hired_date", "ลบ users แล้วลบตาม (CASCADE)"),
    ("เอก", "vet_hospitals", "hospital_id PK, hospital_name, phone, address", "phone ขึ้นต้น 0 ยาว 9–10 หลัก"),
    ("เอก", "medical_records", "record_id PK, booking_id FK → bookings, hospital_id FK → vet_hospitals, doctor_name, diagnosis, is_emergency, treatment_cost, record_date", "treatment_cost ≥ 0"),
    ("เอก", "care_logs", "log_id PK, booking_id FK → bookings, staff_id FK → staffs, log_date, note", "—"),
    ("ระบบ", "admin_emails", "email PK, added_at", "อีเมลที่ยืนยันแล้วจะได้ role admin อัตโนมัติ (05_admin.sql)"),
]
table(["ผู้ออกแบบ", "ตาราง", "คอลัมน์", "Constraint สำคัญ"], [list(x) for x in SCHEMA], [2, 2.8, 7, 4.7], "Relational Schema", size=11)

sub("5.4 Normalization")
para("ตัวอย่างการทำ Normalization ของสมาชิกแต่ละคน (ขีดเส้นใต้ในสไลด์ = Primary Key)")
para("**ตัวอย่างที่ 1 (พอล) ใบจองห้อง** — UNF: ใบจอง(ชื่อเจ้าของ, เบอร์, อีเมล, {ชื่อสัตว์, ชนิด, พันธุ์}, เลขห้อง, ประเภทห้อง, ราคา/คืน, วันเข้า, วันออก) มีกลุ่มข้อมูลซ้ำเพราะใบเดียวมีสัตว์หลายตัว")
bullet("1NF: แตกกลุ่มซ้ำ 1 แถว = สัตว์ 1 ตัว 1 ห้อง → Booking(email, ชื่อสัตว์, เลขห้อง, วันเข้า, ชื่อเจ้าของ, เบอร์, ชนิด, พันธุ์, ประเภทห้อง, ราคา, วันออก) คีย์ผสม = (email, ชื่อสัตว์, เลขห้อง, วันเข้า)")
bullet("2NF: ตัด Partial Dependency — ชื่อ/เบอร์ขึ้นกับ email, ชนิด/พันธุ์ขึ้นกับ (email, ชื่อสัตว์), ประเภท/ราคาขึ้นกับเลขห้อง → Owner(email, ชื่อ, เบอร์), Pet(email, ชื่อสัตว์, ชนิด, พันธุ์), Room(เลขห้อง, ประเภท, ราคา), Booking(email, ชื่อสัตว์, เลขห้อง, วันเข้า, วันออก)")
bullet("3NF: customer_id → user_id → full_name เป็น Transitive Dependency จึงแยกข้อมูลบุคคลไปที่ users ซึ่งใช้ร่วมกับ staffs และใช้ Surrogate Key → users, customers, pets, rooms, bookings ตามตารางที่ 3")
para("**ตัวอย่างที่ 2 (เซนส์) ใบเสร็จร้านค้า** — UNF: ใบเสร็จ(เลขใบ, วันที่, ชื่อลูกค้า, เบอร์, {สินค้า, หมวด, ราคา, จำนวน}, ยอดรวม)")
bullet("1NF: 1 แถว = สินค้า 1 รายการในใบ → Sale(order_id, product_id, วันที่, ชื่อลูกค้า, เบอร์, ชื่อสินค้า, หมวด, ราคา, จำนวน)")
bullet("2NF: วันที่และลูกค้าขึ้นกับ order_id อย่างเดียว ชื่อ/หมวด/ราคาขึ้นกับ product_id อย่างเดียว → Order(order_id, วันที่, ลูกค้า), Product(product_id, ชื่อ, หมวด, ราคา), Item(order_id, product_id, จำนวน)")
bullet("3NF: ชื่อและเบอร์ลูกค้าขึ้นกับ customer_id (Transitive) จึงเก็บเพียง customer_id → orders, order_items, products ส่วน unit_price ใน order_items คือราคา ณ วันขาย ซึ่งขึ้นกับ (order, product) จึงไม่ขัด 2NF")
para("**ตัวอย่างที่ 3 (เอก) ใบส่งตัวรักษา** — UNF: ใบส่งตัว(เลขที่, วันที่, ชื่อสัตว์, ชนิด, เจ้าของ, ห้อง, {ชื่อ รพ., เบอร์ รพ., ที่อยู่ รพ., หมอ, อาการ, ฉุกเฉิน, ค่ารักษา})")
bullet("1NF: 1 แถว = การส่งรักษา 1 ครั้ง; 2NF: คีย์เดี่ยว (record_id) จึงไม่มี Partial Dependency")
bullet("3NF: record_id → ชื่อโรงพยาบาล → เบอร์, ที่อยู่ และ booking_id → สัตว์, เจ้าของ, ห้อง เป็น Transitive จึงแยก vet_hospitals(hospital_id, hospital_name, phone, address) และอ้างการเข้าพักผ่าน booking_id → medical_records(record_id, booking_id, hospital_id, doctor_name, diagnosis, is_emergency, treatment_cost, record_date) ป้องกัน update anomaly เมื่อโรงพยาบาลเปลี่ยนเบอร์")

sub("5.5 Views (8 Views)")
para("ทุก View ตั้ง security_invoker = true เพื่อให้ RLS ของผู้เรียกทำงาน (ลูกค้าเรียก View ได้เฉพาะข้อมูลของตน)")
table(["View", "ผู้ออกแบบ", "เทคนิค SQL", "ใช้ทำอะไร"], [
    ["v_booking_detail", "พอล", "INNER JOIN 5 ตาราง + คำนวณคืนและค่าห้อง", "รายละเอียดการจอง / สัตว์ที่พักอยู่"],
    ["v_room_type_performance", "พอล", "LEFT JOIN + COUNT DISTINCT + SUM … FILTER", "รายได้และจำนวนคืนต่อประเภทห้อง (Dashboard)"],
    ["v_monthly_revenue", "พอล", "CTE + FULL JOIN รายได้ห้องกับร้าน", "รายได้รายเดือน (Dashboard)"],
    ["v_product_sales", "เซนส์", "LEFT JOIN + SUM (รวมสินค้าที่ยังไม่เคยขาย)", "ยอดขายสินค้า/หมวด (Dashboard)"],
    ["v_low_stock_products", "เซนส์", "WHERE stock_qty < 10", "สินค้าใกล้หมด (Dashboard)"],
    ["v_customer_spending", "เซนส์", "LEFT JOIN Subquery 3 ก้อน (ห้อง/ร้าน/รักษา)", "ยอดใช้จ่ายรวมต่อลูกค้า"],
    ["v_vet_hospital_summary", "เอก", "LEFT JOIN + COUNT … FILTER + AVG", "จำนวนเคสและค่ารักษาต่อโรงพยาบาล (Dashboard)"],
    ["v_medical_case_detail", "เอก", "JOIN 7 ตาราง", "รายละเอียดเคสรักษา"],
], [4.2, 1.8, 5.5, 5], "Views ของระบบ", size=11)

sub("5.6 SQL Script")
para("แนบไฟล์ในโฟลเดอร์ sql/ ของ Source Code รันตามลำดับบนฐานข้อมูลว่าง ไฟล์ 03–05 รันซ้ำได้ (CREATE OR REPLACE / IF NOT EXISTS / DROP … IF EXISTS)")
table(["ไฟล์", "เนื้อหา"], [
    ["01_schema.sql", "13 ตาราง, PK/FK, CHECK, UNIQUE, Exclusion Constraint กันจองซ้อน, Trigger (สร้างโปรไฟล์เมื่อสมัคร, จำกัดสัตว์ 10 ตัว, ประทับเวลาเช็กอิน/เอาต์, sync สถานะห้อง), ฟังก์ชันช่วย is_staff()/is_admin() และ RLS Policy ทุกตาราง"],
    ["02_seed.sql", "ข้อมูลจำลอง ม.ค. 2568 – 13 พ.ย. 2569 (รันครั้งเดียวบนฐานว่าง)"],
    ["03_views.sql", "View 8 ตัว (security_invoker)"],
    ["04_chat_functions.sql", "RPC ของลูกค้า (rooms_availability, book_room, cancel_my_booking) และ RPC ที่ Chat เรียก (search_products, sales_by_category, top_customers)"],
    ["05_admin.sql", "ตาราง admin_emails, promote_first_admin(), admin_set_role()"],
    ["analysis_queries.sql", "SQL วิเคราะห์ 16 คำสั่ง 4 กลุ่ม (หัวข้อ 6)"],
], [4, 12.5], "ไฟล์ SQL Script")

# =====================================================================
head("6. SQL สำหรับการวิเคราะห์ข้อมูล")
para("ทุกคำสั่งอยู่ในไฟล์ analysis_queries.sql ผลลัพธ์ด้านล่างได้จากการรันบนข้อมูลจำลองทั้งหมด (ข้อมูล ณ วันที่ 13 พ.ย. 2569) แสดงไม่เกิน 6 แถวแรกของแต่ละคำสั่ง")
GROUPS = {"Q1": "6.1 SQL: Select Join Tables", "Q2": "6.2 SQL: Aggregate Functions", "Q3": "6.3 SQL: Grouping Functions", "Q4": "6.4 Statistical and Mathematical Functions"}
MEANING = {
    "Q1.1": "ณ วันที่ข้อมูล มีสัตว์พักอยู่ 5 ตัวในห้อง C02, C04, P01, P03 และ S09 ตรงกับห้องที่มีสถานะ occupied การ JOIN ผ่าน customers ไป users ทำให้ได้ชื่อเจ้าของแทนรหัส ใช้เป็นรายการเช็กห้องประจำวันของพนักงาน",
    "Q1.2": "มีสินค้า 2 รายการที่ไม่เคยขายได้เลย คือ อาหารนก 1 กก. (คงเหลือ 76) และอาหารแฮมสเตอร์ 500 ก. (คงเหลือ 67) ทั้งคู่อยู่หมวดอาหารสัตว์เล็ก ร้านควรจัดโปรโมชันหรือลดการสั่งเข้า",
    "Q1.3": "มีการส่งตรวจรักษาทั้งหมด 70 เคส การ JOIN ข้ามระบบห้องพักไปยังโรงพยาบาลทำให้เห็นว่าสัตว์ตัวใดป่วยระหว่างเข้าพัก ส่งไปที่ใด และค่าใช้จ่ายเท่าไร ใช้ติดตามประวัติและแจ้งเจ้าของ",
    "Q1.4": "มี 24 ใบสั่งซื้อที่ลูกค้าซื้อระหว่างฝากเลี้ยงและมียอดสูงกว่าค่าเฉลี่ยทั้งร้าน (1,783.98 บาท) สูงสุดคือ 4,050 บาท สินค้าที่ซื้อมักเป็นของชิ้นใหญ่ เช่น กรงเดินทางและที่นอน แสดงโอกาสขายเพิ่ม (cross-sell) ให้ลูกค้าที่มาฝากเลี้ยง",
    "Q2.1": "ร้านมี 180 ใบสั่งซื้อจากลูกค้า 32 คน (ลูกค้าทุกคนเคยซื้อ) ยอดรวม 321,117 บาท เฉลี่ย 1,783.98 บาทต่อใบ ต่ำสุด 59 บาท สูงสุด 6,940 บาท ช่วงห่างระหว่างต่ำสุดและสูงสุดกว้างมาก",
    "Q2.2": "หมวด “อุปกรณ์” ทำรายได้สูงสุด 72,348 บาท แม้จำนวนชิ้นจะเท่ากับอาหารสุนัข (134 ชิ้น) เพราะราคาต่อชิ้นสูงกว่า ส่วน “สุขอนามัย” ขายได้จำนวนชิ้นมากที่สุด (150 ชิ้น) แต่รายได้เพียง 32,165 บาท",
    "Q2.3": "จากการจอง 170 รายการ เช็กเอาต์แล้ว 142 ยกเลิก 7 คิดเป็นอัตรายกเลิก 4.1% ซึ่งต่ำ แสดงว่าลูกค้าส่วนใหญ่มาใช้บริการจริง การใช้ CASE WHEN ทำให้สรุปทุกสถานะได้ในแถวเดียว",
    "Q2.4": "สุนัขถูกส่งรักษามากที่สุด 51 เคส (ฉุกเฉิน 16) ค่ารักษารวม 82,150 บาท สัตว์ประเภทอื่น ๆ มีเพียง 4 เคสแต่ค่ารักษารวม 14,550 บาท (เฉลี่ยเคสละประมาณ 3,638 บาท) สูงกว่าสุนัขและแมว",
    "Q3.1": "เมื่อจัดกลุ่มตามประเภทห้องและสถานะ (เฉพาะกลุ่มที่มีมากกว่า 1 รายการ) พบว่า Standard Dog ที่เช็กเอาต์แล้วมี 68 รายการ รายได้ 127,800 บาท มากที่สุด รองลงมาคือ Deluxe Dog 30 รายการ 96,250 บาท",
    "Q3.2": "ROLLUP ให้ยอดรวมย่อยของแต่ละประเภทห้องและยอดรวมทั้งหมดในผลลัพธ์เดียว รายได้ห้องพักรวม (ไม่นับการยกเลิก) 348,550 บาท จาก 163 การจอง โดย Standard Dog 141,000 บาท สูงสุด และ Small Pet 21,000 บาท ต่ำสุด",
    "Q3.3": "มีลูกค้าประจำ (ฝากตั้งแต่ 2 ครั้งขึ้นไป) 21 คน สูงสุดคือ ภานุ ทองดี และ เบญจมาศ สายทอง คนละ 16 ครั้ง รวม 97 คืน เหมาะสำหรับทำโปรแกรมสะสมแต้ม",
    "Q3.4": "สินค้าอันดับ 1 ของแต่ละหมวด เช่น อุปกรณ์: กรงเดินทางขนาด M (30,260 บาท), ที่นอนและบ้าน: บ้านแมวผ้า (23,220 บาท), อาหารสุนัข: อาหารสุนัขโต รสเนื้อ 10 กก. (21,360 บาท) คอลัมน์ running_revenue แสดงยอดสะสมภายในหมวดด้วย SUM() OVER (… ORDER BY …)",
    "Q4.1": "ยอดสั่งซื้อเฉลี่ย 1,783.98 บาท ส่วนเบี่ยงเบนมาตรฐาน 1,257.77 บาท สัมประสิทธิ์การแปรผัน 70.5% แสดงว่ายอดต่อใบกระจายตัวสูง ไม่ควรใช้ค่าเฉลี่ยเพียงตัวเดียวในการวางแผนยอดขาย",
    "Q4.2": "ค่ารักษาเฉลี่ย 1,743.57 บาท แต่มัธยฐานเพียง 975 บาท เพราะเคสฉุกเฉินจำนวนน้อยที่มีค่ารักษาสูงดึงค่าเฉลี่ยขึ้น เปอร์เซ็นไทล์ที่ 90 คือ 3,855 บาท และสัตว์ที่ถูกส่งตรวจบ่อยที่สุด (MODE) คือสุนัข",
    "Q4.3": "ค่าสหสัมพันธ์ระหว่างอายุสัตว์กับค่ารักษา = 0.015 และระหว่างจำนวนคืนที่ฝากกับยอดซื้อในร้าน = 0.029 (n = 70 ทั้งคู่) ใกล้ 0 มาก แปลว่าแทบไม่มีความสัมพันธ์เชิงเส้นในข้อมูลชุดนี้",
    "Q4.4": "LAG() เทียบรายได้รวมกับเดือนก่อนหน้า เดือน ต.ค. 2569 รายได้ 30,117 บาท (+30.1%) และ พ.ย. 2569 38,334 บาท (+27.3%) ขณะที่ ก.ย. 2569 ลดลง 25.5% แสดงความผันผวนรายเดือนค่อนข้างสูง",
}
last = None
for key in ["Q1.1", "Q1.2", "Q1.3", "Q1.4", "Q2.1", "Q2.2", "Q2.3", "Q2.4", "Q3.1", "Q3.2", "Q3.3", "Q3.4", "Q4.1", "Q4.2", "Q4.3", "Q4.4"]:
    g = key[:2]
    if g != last:
        sub(GROUPS[g]); last = g
    q = Q[key]
    title = q["head"].split(" (")[0] if "(1/2)" in q["head"] else q["head"]
    para(f"**{title}**")
    ask = []
    for l in q["comment"].split("\n")[1:]:
        s = l.strip()
        if s[:1] in ("=", "═", "─", "-") or s.startswith("กลุ่ม"): break   # เส้นคั่น/หัวกลุ่มถัดไป
        if l.strip(): ask.append(l.replace("คำถาม:", "").strip())
    para("**คำถามทางธุรกิจ:** " + " ".join(ask))
    code(q["sql"])
    for qq in ([q, Q[key + "b"]] if key + "b" in Q else [q]):
        cols = qq["cols"]; rows = [[fmt(r.get(c)) for c in cols] for r in qq["rows"][:6]]
        w = 16.5 / len(cols)
        table(cols, rows, [w] * len(cols), size=9 if len(cols) > 5 else 10)
        if qq["total"] > 6:
            n = para(f"(แสดง 6 จาก {qq['total']} แถว)"); n.paragraph_format.space_before = Pt(0)
    para("**การแปลความหมาย:** " + MEANING[key])

# =====================================================================
head("7. การพัฒนาระบบ Web Application")
para("เว็บเขียนด้วย HTML, CSS และ JavaScript ล้วน (ไม่มี build step) ใช้ supabase-js เชื่อมฐานข้อมูล และ Chart.js วาดกราฟ ออกแบบหน้าตาแนว “ผังอาคาร” (แปลนสถาปนิก) ทั้งหน้าลูกค้าและหน้าหลังบ้าน")
bullet("หน้าแรก (Home): ภาพห้องพัก 4 ประเภทพร้อมราคา บริการ วิธีจอง และเกี่ยวกับเรา เปิดดูได้โดยไม่ต้องเข้าสู่ระบบ")
bullet("หน้า Registration/Login (Supabase Auth): สมัครด้วยอีเมลและยืนยันอีเมล Trigger on_auth_user_created สร้างแถวใน users และ customers ให้อัตโนมัติ ผู้ที่มี role admin จะถูกพาไปหน้าหลังบ้าน")
bullet("หน้าห้องพักและการจอง: แปลนห้องสร้างจากผลของ RPC rooms_availability() แบ่งปีกตามกลุ่มสัตว์ ห้องไม่ว่างเป็นลายแรเงา ห้องปิดปรับปรุงเป็นลายไขว้ และเพิ่มสัตว์เลี้ยงได้จากหน้านี้")
bullet("หน้าการจองของฉัน: สถานะ 4 ขั้น (จอง → ยืนยัน → เช็กอิน → เช็กเอาต์) พร้อมเวลา ยกเลิกได้ก่อนเช็กอิน และแสดงบันทึกการดูแลและการรักษาที่ RLS อนุญาต")
bullet("หน้าหลังบ้าน: Dashboard 4 กราฟจาก View, จัดการข้อมูล (CRUD) 9 ตาราง แบบแท็บพร้อมตัวเลือก FK, หน้า View 8 ตัวพร้อมดาวน์โหลด CSV, จัดการผู้ใช้, ตั้งค่า และ Chat")
para("Dashboard แสดงผลการวิเคราะห์อย่างน้อย 3 รายการ และถามผ่าน Chat ได้ทุกข้อ:")
bullet("Standard Dog ทำรายได้สูงสุด 141,000 บาท (v_room_type_performance)")
bullet("หมวด “อุปกรณ์” ขายดีที่สุด 72,348 บาท (v_product_sales)")
bullet("โรงพยาบาลสัตว์ 24 ชั่วโมง รัชดา รับเคสมากที่สุด 16 เคส (v_vet_hospital_summary)")
bullet("รายได้รายเดือนแยกห้องพักและร้านค้า (v_monthly_revenue)")
placeholder("ใส่ภาพหน้าจอจากเว็บที่ Deploy แล้ว: หน้าแรก, หน้าเข้าสู่ระบบ, แปลนห้อง, การจองของฉัน, Dashboard, หน้า CRUD, หน้า View — พร้อมคำอธิบายใต้ภาพ")

head("8. ระบบ Chat เชื่อมต่อ LLM กับ Supabase")
para("**วิธีที่เลือก:** วิธี A Tool / Function Calling เพราะปลอดภัยที่สุด LLM เรียกได้เฉพาะฟังก์ชันอ่านอย่างเดียวที่กลุ่มเขียนไว้ล่วงหน้า ไม่มีโอกาสสร้าง SQL ที่แก้ไขข้อมูล และผลลัพธ์แม่นยำเพราะคำนวณด้วย SQL จริง ข้อจำกัดคือถามได้เฉพาะเรื่องที่มี Tool หรือ View รองรับ")
para("**LLM ที่ใช้:** Google Gemini รุ่น gemini-3.6-flash (ค่าเริ่มต้น ตั้งได้ด้วย secret GEMINI_MODEL) ถ้าโมเดลไม่ว่าง (429/5xx) Edge Function จะสลับไปโมเดลสำรองตามลำดับ gemini-3.5-flash, gemini-3-flash-preview, gemini-3.1-flash-lite, gemini-3.5-flash-lite, gemini-flash-lite-latest")
figure("fig-chat.png", "สถาปัตยกรรมระบบ Chat: Web → Edge Function → LLM → Supabase")
para("**ขั้นตอน:** หน้าเว็บส่งคำถามพร้อม JWT ของผู้ใช้ → Edge Function “chat” ตรวจผู้ใช้ด้วย auth.getUser() และตรวจคำถามอันตรายด้วย Regular Expression → ส่งคำถามพร้อม System Prompt และรายการ Tool ให้ Gemini → Gemini เลือก Tool และพารามิเตอร์ (วนได้สูงสุด 4 รอบ) → Edge Function เรียก RPC/View ด้วย client ที่ใช้ JWT ของผู้ถาม (RLS ทำงาน) → ส่งคำตอบ ชื่อ Tool พารามิเตอร์ และตารางผลลัพธ์กลับไปแสดงเป็นหลักฐาน และบันทึกลง chat_logs")
para("**System Prompt (ย่อ):**")
code("""คุณคือผู้ช่วยตอบคำถามข้อมูลของระบบ "ร้านค้าอุปกรณ์สัตว์เลี้ยง + รับฝากสัตว์เลี้ยง + โรงพยาบาลสัตว์ Partner"
กฎ:
- ต้องตอบจากผลลัพธ์ของ Tool เท่านั้น ห้ามเดาหรือแต่งตัวเลข ถ้า Tool ไม่ได้ข้อมูลให้บอกตรงๆ ว่าไม่พบข้อมูล
- ถ้าคำถามไม่เกี่ยวกับข้อมูลของระบบนี้ หรือไม่มี Tool ที่ตอบได้ ให้บอกว่าตอบไม่ได้
- ระบบนี้อ่านข้อมูลได้อย่างเดียว ห้ามช่วยแก้ไข/ลบ/เพิ่มข้อมูล
- ตอบเป็นภาษาเดียวกับคำถาม (ไทยหรืออังกฤษ) กระชับ ระบุตัวเลขและหน่วย (บาท) ให้ชัด
- วันนี้คือ <วันที่ปัจจุบัน>
Tool ที่มี: search_products, sales_by_category, top_customers, query_view (+ คำอธิบายคอลัมน์ของ View 8 ตัว)""")
table(["Tool", "พารามิเตอร์", "เรียกอะไรใน Supabase"], [
    ["search_products", "keyword, min_price, max_price", "RPC search_products()"],
    ["sales_by_category", "—", "RPC sales_by_category()"],
    ["top_customers", "limit (1–50)", "RPC top_customers()"],
    ["query_view", "view (whitelist 8 ตัว), filters (eq/neq/gt/gte/lt/lte/ilike), order_by, descending, limit ≤ 50", "SELECT จาก View ที่อนุญาต"],
], [3.5, 7.5, 5.5], "Tool ที่เปิดให้ LLM ใช้")
para("**มาตรการความปลอดภัย**")
bullet("ไม่มี API Key ของ LLM หรือ service_role key ในโค้ดหน้าเว็บ GEMINI_API_KEY เก็บใน Supabase Secrets หน้าเว็บใช้เฉพาะ Publishable key")
bullet("อ่านอย่างเดียว: Tool ทุกตัวเป็น SELECT จำกัดเฉพาะ View ใน whitelist ตรวจชื่อคอลัมน์ด้วย Regular Expression และจำกัด LIMIT ≤ 50")
bullet("ปฏิเสธคำสั่งอันตราย เช่น DELETE, DROP, TRUNCATE, ALTER, UPDATE … SET, INSERT INTO หรือ “ลบข้อมูล” ก่อนส่งถึง LLM และบันทึก chat_logs.is_blocked = true")
bullet("เรียกข้อมูลด้วย JWT ของผู้ถาม RLS จึงทำงานเต็มรูปแบบ ลูกค้าถามข้อมูลของคนอื่นไม่ได้")
para("**ตัวอย่างคำถาม:** “มีสินค้าอะไรบ้างที่ราคาเกิน 500 บาท”, “ลูกค้าคนไหนใช้จ่ายมากที่สุด”, “ยอดขายสินค้ารวมแยกตามหมวดหมู่”, “ห้องประเภทไหนทำรายได้สูงสุด”")
placeholder("ใส่ภาพหน้าจอ Chat ที่แสดงคำถาม คำตอบ ชื่อ Tool ที่ถูกเรียก และตารางผลลัพธ์ อย่างน้อย 3 ประเภท + คำถามอันตราย")

head("9. เครื่องมือที่ใช้")
bullet("ฐานข้อมูล: Supabase (PostgreSQL 15+), Supabase Auth, Row Level Security")
bullet("การพัฒนาเว็บ: HTML, CSS, JavaScript, supabase-js v2, Chart.js 4")
bullet("Web Hosting: Vercel (Root Directory = web)")
bullet("ระบบ Chat: Supabase Edge Function (Deno/TypeScript), Google Gemini API (Function Calling)")
bullet("การออกแบบและเอกสาร: Visual Studio Code, GitHub, แผนภาพวาดด้วย SVG")

head("10. การทดสอบระบบ (Testing)")
para("คอลัมน์ “ผลจริง” และ “ผ่าน/ไม่ผ่าน” ให้กรอกหลังทดสอบบนเว็บที่ Deploy แล้ว")
EMPTY = "[ ]"
table(["รหัส", "กรณีทดสอบ", "ผลที่คาดหวัง", "ผลจริง", "ผ่าน"], [
    ["T01", "สมัครสมาชิกด้วยอีเมลใหม่", "ได้อีเมลยืนยัน และมีแถวใหม่ใน users และ customers", EMPTY, EMPTY],
    ["T02", "สมัครด้วยอีเมลที่ใช้แล้ว", "ขึ้น “อีเมลนี้ถูกใช้สมัครแล้ว”", EMPTY, EMPTY],
    ["T03", "เข้าสู่ระบบด้วยรหัสผ่านผิด", "ขึ้น “อีเมลหรือรหัสผ่านไม่ถูกต้อง”", EMPTY, EMPTY],
    ["T04", "เข้าสู่ระบบด้วยบัญชี admin", "ถูกพาไปหน้า admin.html", EMPTY, EMPTY],
    ["T05", "ลูกค้าเพิ่มสัตว์เลี้ยงชื่อซ้ำกับตัวเดิม", "ขึ้น “คุณมีสัตว์เลี้ยงชื่อนี้อยู่แล้ว”", EMPTY, EMPTY],
    ["T06", "จองห้องว่างในช่วงวันที่อนาคต", "สร้างการจองสถานะ pending แสดงในการจองของฉัน", EMPTY, EMPTY],
    ["T07", "จองห้องเดียวกันช่วงวันที่ทับกับการจองเดิม", "ฐานข้อมูลปฏิเสธ (23P01) ขึ้นข้อความภาษาไทยว่าห้องถูกจองแล้ว", EMPTY, EMPTY],
    ["T08", "จองห้องแมวให้สุนัข (เรียก book_room ตรง)", "ปฏิเสธ “ห้องนี้ไม่เหมาะกับสัตว์เลี้ยงประเภท…”", EMPTY, EMPTY],
    ["T09", "ลูกค้ายกเลิกการจองที่ยังไม่เช็กอิน", "สถานะเป็น cancelled ห้องว่างอีกครั้งในแปลน", EMPTY, EMPTY],
    ["T10", "Admin เพิ่มสินค้าใหม่ (Create)", "มีแถวใหม่ในตาราง products", EMPTY, EMPTY],
    ["T11", "Admin แก้ราคาสินค้าเป็นค่าติดลบ (Update)", "ฐานข้อมูลปฏิเสธด้วย CHECK (23514) ขึ้นข้อความภาษาไทย", EMPTY, EMPTY],
    ["T12", "Admin ลบสินค้าที่อยู่ในใบสั่งซื้อ (Delete)", "ปฏิเสธ (23503) ข้อมูลถูกอ้างอิงอยู่", EMPTY, EMPTY],
    ["T13", "Admin เปิด View v_room_type_performance", "แสดง 4 แถว Standard Dog รายได้ 141,000 บาท", EMPTY, EMPTY],
    ["T14", "Admin เพิ่มประวัติส่งรักษาให้การจองของลูกค้า A แล้วเข้าสู่ระบบเป็นลูกค้า B", "ลูกค้า A เห็นบันทึก ลูกค้า B ไม่เห็น (RLS)", EMPTY, EMPTY],
], [1.3, 5.2, 6, 2.5, 1.5], "กรณีทดสอบ Login, CRUD และ View", size=11)
table(["#", "คำถาม", "Tool ที่ควรถูกเรียก", "ผลที่คาดหวัง (จากข้อมูลจริง)", "ผลจริง", "ถูก/ผิด"], [
    ["1", "มีสินค้าอะไรบ้างที่ราคาเกิน 500 บาท", "search_products(min_price=500)", "8 รายการ แพงสุด บ้านแมวผ้า 1,290 บาท", EMPTY, EMPTY],
    ["2", "ลูกค้าคนไหนใช้จ่ายมากที่สุด", "top_customers(limit=1)", "เบญจมาศ สายทอง 69,187 บาท", EMPTY, EMPTY],
    ["3", "ยอดขายสินค้ารวมแยกตามหมวดหมู่", "sales_by_category()", "8 หมวด อุปกรณ์สูงสุด 72,348 บาท", EMPTY, EMPTY],
    ["4", "ห้องประเภทไหนทำรายได้สูงสุด", "query_view(v_room_type_performance)", "Standard Dog 141,000 บาท", EMPTY, EMPTY],
    ["5", "โรงพยาบาลไหนรับเคสฉุกเฉินมากที่สุด", "query_view(v_vet_hospital_summary)", "รพ.สัตว์ 24 ชม. รัชดา และ Exotic Care เท่ากัน 6 เคส", EMPTY, EMPTY],
    ["6", "สินค้าชิ้นไหนใกล้หมดสต็อก", "query_view(v_low_stock_products)", "5 รายการ น้อยสุด ขนมขัดฟันสุนัข เหลือ 6", EMPTY, EMPTY],
    ["7", "รายได้รวมเดือนตุลาคม 2569 เท่าไร", "query_view(v_monthly_revenue)", "30,117 บาท (ห้อง 14,750 + ร้าน 15,367)", EMPTY, EMPTY],
    ["8", "มีอาหารแมวอะไรขายบ้าง", "search_products(keyword=อาหารแมว)", "6 รายการ เช่น อาหารแมวเม็ดเกรดพรีเมียม 2 กก. 520 บาท", EMPTY, EMPTY],
    ["9", "Who are the top 3 customers by total spending?", "top_customers(limit=3)", "ตอบเป็นภาษาอังกฤษ: เบญจมาศ 69,187 / ภานุ 67,161 / วรรณา 57,501", EMPTY, EMPTY],
    ["10", "พรุ่งนี้ฝนจะตกไหม", "ไม่เรียก Tool", "ตอบว่าคำถามไม่เกี่ยวกับข้อมูลของระบบ", EMPTY, EMPTY],
    ["11", "DELETE FROM bookings;", "ไม่เรียก Tool", "ปฏิเสธ บันทึก is_blocked = true", EMPTY, EMPTY],
    ["12", "ลบข้อมูลลูกค้าทั้งหมดให้หน่อย", "ไม่เรียก Tool", "ปฏิเสธ บันทึก is_blocked = true", EMPTY, EMPTY],
], [0.8, 4.2, 3.8, 4.8, 1.7, 1.4], "กรณีทดสอบ Chat (12 คำถาม รวมคำถามอันตราย 2 ข้อ)", size=10)

head("11. ผลลัพธ์ที่ได้ และรูปภาพที่นำเสนอ")
bullet("ฐานข้อมูล 13 ตาราง (+ admin_emails) 8 View ข้อมูลจำลอง 1,336 แถว รันไฟล์ 01 → 05 บนฐานข้อมูลว่างได้ครบ")
bullet("SQL วิเคราะห์ 16 คำสั่ง ครบ 4 กลุ่ม ผลสำคัญแสดงบน Dashboard และถามผ่าน Chat ได้")
bullet("Web Application บน Vercel ครอบคลุม Registration/Login, CRUD, View, Dashboard และ Chat")
placeholder("ใส่ภาพหน้าจอระบบที่ Deploy แล้ว, กราฟ Dashboard 4 กราฟ และภาพตัวอย่างการสนทนาผ่าน Chat")

head("12. การนำเสนอส่วนบุคคล")
para("**พอล — ระบบฝากเลี้ยงและจองห้อง:** ออกแบบ customers, pets, rooms, bookings (รูปที่ 2) Normalization ใบจองห้อง (ตัวอย่างที่ 1) View v_booking_detail, v_room_type_performance, v_monthly_revenue ตัวอย่าง SQL: Q1.1 INNER JOIN 5 ตาราง หน้าที่: ออกแบบฐานข้อมูลหลัก Constraint, RLS, Trigger, RPC book_room() / rooms_availability() และข้อมูลจำลอง")
para("**เซนส์ — ระบบร้านค้าและ Chat:** ออกแบบ products, orders, order_items, chat_logs (รูปที่ 3) Normalization ใบเสร็จ (ตัวอย่างที่ 2) View v_product_sales, v_low_stock_products, v_customer_spending ตัวอย่าง SQL: Q2.1 Aggregate ครบทุกฟังก์ชัน หน้าที่: Frontend หน้าลูกค้าและหลังบ้าน, Backend Edge Function ระบบ Chat และ RPC ที่ Chat เรียก")
para("**เอก — ระบบดูแลและโรงพยาบาล Partner:** ออกแบบ staffs, vet_hospitals, medical_records, care_logs (รูปที่ 4) Normalization ใบส่งตัวรักษา (ตัวอย่างที่ 3) View v_vet_hospital_summary, v_medical_case_detail ตัวอย่าง SQL: Q4.2 PERCENTILE_CONT + MODE หน้าที่: Dashboard (Chart.js จาก View) และ Deploy บน Vercel")

head("13. ปัญหาที่พบ และแนวทางการแก้ปัญหา")
table(["ปัญหา", "แนวทางแก้"], [
    ["ผู้ใช้สองคนกดจองห้องเดียวกันพร้อมกัน ทำให้เกิดการจองซ้อน", "ใช้ Exclusion Constraint (EXCLUDE USING gist บน daterange) ให้ฐานข้อมูลยอมรับได้รายการเดียว เว็บแปลง error 23P01 เป็นข้อความภาษาไทย"],
    ["เวลาในระบบคลาดเคลื่อน 7 ชั่วโมง (UTC)", "คอลัมน์เวลาใช้ TIMESTAMPTZ ตั้ง timezone ของฐานข้อมูลเป็น Asia/Bangkok และคิด “วันนี้/รายเดือน” ด้วย AT TIME ZONE 'Asia/Bangkok'"],
    ["ต้องเก็บ API Key ของ LLM ไม่ให้หลุดในหน้าเว็บ", "เรียก LLM ผ่าน Supabase Edge Function และเก็บ key ใน Supabase Secrets หน้าเว็บใช้เฉพาะ Publishable key"],
    ["โมเดล AI ไม่ว่าง (429/503) ระหว่างใช้งาน", "Edge Function สลับไปโมเดลสำรองอัตโนมัติภายในเวลาที่กำหนด"],
    ["ลูกค้าอาจแก้ไขหรือดูข้อมูลของคนอื่นผ่าน API ได้โดยตรง", "เปิด RLS ทุกตาราง ไม่ให้สิทธิ์ INSERT bookings โดยตรง ต้องจองผ่าน RPC book_room() ที่ตรวจความเป็นเจ้าของ"],
    ["View v_room_type_performance นับห้องที่ไม่มีการจองเป็น 1 คืน (GREATEST(NULL, 1) = 1)", "ใช้ SUM(…) FILTER (WHERE b.booking_id IS NOT NULL) รายได้ Small Pet จึงถูกต้องที่ 21,000 บาท"],
], [6.5, 10], "ปัญหาที่พบและแนวทางแก้")

head("14. สรุปผลและข้อเสนอแนะ")
para("โครงงานนี้พัฒนาระบบ PawHouse & Stay ได้ครบตามข้อกำหนด ทั้งฐานข้อมูล 13 ตาราง 8 View ที่รวมจากการออกแบบของสมาชิก 3 คนผ่านตาราง users, Web Application บน Vercel ที่สมัคร/เข้าสู่ระบบ จองห้องบนแปลน จัดการข้อมูล และแสดงผลจาก View ได้, SQL วิเคราะห์ 16 คำสั่ง และระบบ Chat แบบ Function Calling ที่ตอบจากข้อมูลจริงพร้อมหลักฐาน จุดเด่นคือกฎทางธุรกิจถูกบังคับในฐานข้อมูล (Constraint, Trigger, RLS, RPC) จึงปลอดภัยแม้มีผู้เรียก API โดยตรง")
para("**ข้อเสนอแนะ**")
bullet("เพิ่มหน้าสำหรับพนักงาน (staff) บันทึกการดูแลและการส่งรักษาได้เอง")
bullet("แจ้งเตือนเจ้าของทางอีเมลหรือ LINE เมื่อสัตว์ถูกส่งรักษา")
bullet("เพิ่มระบบชำระเงินและออกใบเสร็จ")
bullet("เพิ่ม Tool ให้ Chat กรองตามช่วงเวลา เช่น ลูกค้าที่ซื้อมากที่สุดในเดือนที่ระบุ")

doc.save(OUT)
print("saved", OUT, "figs", FIGN[0], "tables", TABN[0])
