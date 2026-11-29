// ===================================================================
// ตั้งค่าเว็บ PawHouse & Stay (แก้ไฟล์นี้ก่อน deploy)
//
// 1) ADMIN_EMAILS — อีเมลของผู้ดูแลระบบ
//    ทุกคนเข้าสู่ระบบที่ index.html ถ้าพิมพ์อีเมลในรายการนี้ หน้าเว็บจะบอกว่าจะไปหน้าหลังบ้าน
//    การพาไป admin.html จริงตัดสินจาก role ในฐานข้อมูล (ต้องอยู่ในตาราง admin_emails + ยืนยันอีเมล — ดู sql/05_admin.sql)
//    ⚠️ รายการนี้ใครเปิดไฟล์ก็เห็น ความปลอดภัยจริงมาจาก Confirm email + admin_emails + RLS
//
// 2) SUPABASE_URL / SUPABASE_KEY — (ไม่บังคับ) ให้ทุกคนที่เปิดเว็บเชื่อมโปรเจกต์ของคุณทันที
//    ถ้าใส่ไว้ ค่านี้มาก่อนค่าที่จำไว้ในเบราว์เซอร์เสมอ
//    ถ้าปล่อยว่าง: admin กรอก URL ที่หน้า admin.html (จำไว้ในเบราว์เซอร์นั้น)
//    แล้วดาวน์โหลด config.js จากหน้า "ตั้งค่า" มาวางทับไฟล์นี้ เพื่อให้ลูกค้าทุกเครื่องใช้งานได้
//      SUPABASE_URL : https://<Project ID>.supabase.co
//      SUPABASE_KEY : Publishable key (sb_publishable_...)
//
// ⚠️ ห้ามใส่ Secret key (sb_secret_...) / service_role / API key ของ LLM ในไฟล์นี้เด็ดขาด
// ===================================================================
const CONFIG = {
  ADMIN_EMAILS: [
    "yanakorn.yodu@bumail.net",
  ],
  SUPABASE_URL: "https://iggutqocxchfvdqysrkx.supabase.co",
  SUPABASE_KEY: "sb_publishable_wFnfvIaO4IP5SqKEyt9ACQ_8tEXumJP",
};
