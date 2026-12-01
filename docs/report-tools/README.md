# เครื่องมือสร้างรายงาน (ไม่ใช่ส่วนของเว็บ)

ไฟล์ในโฟลเดอร์นี้ใช้สร้าง `docs/AIE313_Report_PawHouse.docx` และ `docs/PawHouse_Dataset.zip` ใหม่ เมื่อแก้ SQL หรืออยากอัปเดตตัวเลขในรายงาน

| ไฟล์ | ใช้ทำอะไร |
|---|---|
| `run_sql.mjs` | รัน `sql/01` → `05` บนฐานข้อมูลว่าง (PGlite = PostgreSQL ที่รันในหน่วยความจำ) แล้วรัน `analysis_queries.sql` ทั้ง 16 คำสั่ง เขียนผลเป็น `out/results.json` และ CSV ของทุกตาราง/View ใน `out/dataset/` |
| `results.json` | ผลลัพธ์ที่ใช้ในรายงานฉบับปัจจุบัน (คัดลอกมาจาก `out/results.json`) |
| `build_report.py` | เปิด `AIE313_Template.docx` ของอาจารย์ แล้วเติมเนื้อหาทั้ง 14 หัวข้อ รูป และตารางผลลัพธ์ |
| `figs/` | รูปประกอบรายงาน: Use Case, สถาปัตยกรรม Chat, ER รวม และ ER ของแต่ละคน |
| `AIE313_Template.docx` | Template รายงานจากอาจารย์ |

## สร้างใหม่

```bash
cd docs/report-tools
npm install                 # ครั้งแรกเท่านั้น
npm run sql                 # ได้ out/results.json + out/dataset/*.csv
cp out/results.json results.json
pip install python-docx     # ครั้งแรกเท่านั้น
python build_report.py      # เขียนทับ ../AIE313_Report_PawHouse.docx
```

ไฟล์ .docx ที่สร้างใหม่จะไม่มีสิ่งที่กรอกเองในภายหลัง (ชื่อ-รหัส ภาพหน้าจอ ผลทดสอบจริง) ให้กรอกใหม่หรือคัดลอกจากฉบับเดิม
