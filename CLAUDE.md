# กลุ่มงานเภสัชกรรมและคุ้มครองผู้บริโภค รพ.ถ้ำพรรณรา — Web App

## Overview
Static HTML web application (no build step, no framework) สำหรับงานเภสัชกรรมโรงพยาบาลถ้ำพรรณรา
แต่ละหน้าเป็น self-contained HTML file รวม CSS และ JavaScript ในไฟล์เดียว

## Design System
CSS variables (defined in `:root` ของแต่ละไฟล์):
- `--primary: #1A5E38` (เขียวเข้ม)
- `--primary-dark: #124228`
- `--gold: #C49A22`
- `--bg: #F4F7F5`
- `--surface: #ffffff`
- Font family: `'Noto Sans Thai', 'Sarabun', sans-serif`

## Development Notes
- ภาษาไทยเป็นหลัก

## กันปัญหาที่แก้แล้วกลับมาซ้ำ (ผู้ใช้ขอ 2026-12-03)
- ทุกครั้งที่แก้ปัญหาที่ผู้ใช้แจ้ง ต้องเพิ่มเทสต์ที่จำลองเคสนั้น (ข้อมูลสมมติ) ใน commit เดียวกัน และลองว่าเทสต์ไม่ผ่านกับโค้ดเดิม
  - กติกาสติกเกอร์/ใบสรุปยา (ชื่อยา วิธีใช้ย่อ หน่วย ยาไหนพิมพ์ เลย์เอาต์) → `tests/browser/sticker-rules.test.mjs` / `sticker-loose.test.mjs`
- ก่อน push ต้องผ่านเทสต์ทั้งหมด: `.githooks/pre-push` รัน unit + browser ทุกไฟล์ (เปิดใช้ต่อเครื่อง: `git config core.hooksPath .githooks`)
  - ห้ามปล่อยเทสต์แดงค้าง ห้าม `--no-verify` — เทสต์ไม่ผ่านเพราะพฤติกรรมเปลี่ยนตามที่ผู้ใช้ขอ = แก้เทสต์พร้อมเหตุผล/วันที่ในคอมเมนต์
- แก้เลย์เอาต์ใบสรุปยา: ตรวจข้อบังคับทุกดวง (ยาที่ไม่ได้แยกสองบรรทัดอยู่บรรทัดเดียว · ไม่ล้นกรอบ) ไม่ใช่ดูแค่เคสที่แจ้ง
- ข้อมูลจาก bridge (PowerShell ConvertTo-Json) array 1 ตัวมาเป็นค่าเดี่ยว / array ว่างมาเป็น "" — ฝั่งหน้าเว็บต้องรับได้ทั้งสองแบบ

