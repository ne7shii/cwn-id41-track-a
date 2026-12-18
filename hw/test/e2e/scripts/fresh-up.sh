#!/usr/bin/env bash
# TC-BOOT-1 · วัดการเปิดระบบด้วย "คำสั่งมาตรฐาน" (README / DESIGN §7.1) ที่พอร์ต 3430
# ผล: test/evidence/run/boot.json (t_cmd_start · t_cmd_end · t_health200 · services · health_body)
# ใช้:  bash test/e2e/scripts/fresh-up.sh            (จากโฟลเดอร์ app/)
#       KEEP_UP=1 → ไม่ปิดระบบ 3430 หลังวัด (ค่าเริ่ม: down -v หลังวัดเพื่อไปเปิดชุดทดสอบบน 3431)
set -uo pipefail
APP_DIR="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$APP_DIR"
OUT="${BOOT_JSON:-$APP_DIR/test/evidence/run/boot.json}"
mkdir -p "$(dirname "$OUT")"
now_ms() { date +%s%3N; }

echo "[fresh-up] docker compose down -v (โปรเจกต์มาตรฐาน)"
docker compose down -v --remove-orphans >/dev/null 2>&1 || true

# ขั้น cp .env.example .env ตาม README · ไฟล์ .env ไม่ใช่ของบล็อกนี้ จึงคัดลอกเฉพาะเมื่อยังไม่มี
ENV_NOTE="cp .env.example .env"
if [ ! -f .env ]; then cp .env.example .env; ENV_NOTE="copied"
elif cmp -s .env .env.example; then ENV_NOTE=".env == .env.example (ไม่ต้องคัดลอก)"
else ENV_NOTE=".env ต่างจาก .env.example (ไม่เขียนทับ · ตรวจ BUG_MODE ด้านล่าง)"; fi

T0=$(now_ms)
echo "[fresh-up] docker compose up -d --build  (start=$T0)"
docker compose up -d --build > "$APP_DIR/.tmp-D05/fresh-up-build.log" 2>&1
RC=$?
T1=$(now_ms)
echo "[fresh-up] command exit=$RC end=$T1 ($(( (T1-T0)/1000 )) s)"

TH=""; BODY=""; DEADLINE=$(( T1 + 600000 ))
while [ "$(now_ms)" -lt "$DEADLINE" ]; do
  BODY=$(curl -s -m 3 -w '\n%{http_code}' http://127.0.0.1:3430/api/health 2>/dev/null || true)
  CODE=$(printf '%s' "$BODY" | tail -n1)
  if [ "$CODE" = "200" ]; then TH=$(now_ms); BODY=$(printf '%s' "$BODY" | head -n1); break; fi
  sleep 2
done
SERVICES=$(docker compose ps --format '{{.Service}}' 2>/dev/null | sort | paste -sd, -)
STATES=$(docker compose ps --format '{{.Service}}={{.State}}' 2>/dev/null | sort | paste -sd, -)
BUGMODE=$(grep -E '^BUG_MODE=' .env | cut -d= -f2)
node -e '
const [out,t0,t1,th,rc,body,svc,st,env,bug]=process.argv.slice(1);
const o={command:"docker compose up -d --build",port:3430,exit_code:+rc,
 t_cmd_start:+t0,t_cmd_end:+t1,t_health200:th?+th:null,
 cmd_seconds:(t1-t0)/1000, health_after_cmd_seconds: th?(th-t1)/1000:null,
 health_body:body||null, services:svc?svc.split(","):[], states:st?st.split(","):[],
 env_note:env, bug_mode:bug, measured_at:new Date().toISOString()};
require("fs").writeFileSync(out, JSON.stringify(o,null,2)); console.log(JSON.stringify(o));
' "$OUT" "$T0" "$T1" "$TH" "$RC" "$BODY" "$SERVICES" "$STATES" "$ENV_NOTE" "$BUGMODE"

if [ "${KEEP_UP:-0}" != "1" ]; then
  echo "[fresh-up] docker compose down -v (ปิดรอบวัด)"
  docker compose down -v >/dev/null 2>&1 || true
fi
