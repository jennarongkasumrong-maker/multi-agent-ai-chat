# Multi-Agent AI Personal Assistant Web App

ระบบผู้ช่วยส่วนตัว AI 3 บุคลิก (**น้องมะลิ, พี่วิน, เจ๊ปุ๊ก**) ที่สามารถประสานงานส่งต่องานกันเป็นทีม ค้นหาข้อมูลล่าสุดจากอินเทอร์เน็ต สร้างรูปภาพ และสร้างไฟล์โค้ด/เอกสาร/ตาราง CSV พร้อมระบบกระเป๋าเหรียญบน Supabase

## โครงสร้างระบบ
- **Frontend:** `index.html` (Tailwind CSS + Supabase JS SDK)
- **Backend:** `supabase/functions/rapid-responder/index.ts` (Supabase Edge Functions + Gemini API Key Rotation)
