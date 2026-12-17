'use client';
/** แสดงเวลา UTC ของเซิร์ฟเวอร์แบบเดินทุกวินาที (ใช้ส่วนต่างจากเวลาเซิร์ฟเวอร์ตอน render ไม่ใช้นาฬิกาเครื่องผู้ใช้ตรง ๆ) */
import { useEffect, useState } from 'react';

const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

export default function LiveStamp({ head, tail, serverNow }: { head: string; tail: string; serverNow: number }) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const offset = serverNow - Date.now();
    const id = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(id);
  }, [serverNow]);
  return <span data-testid="build-stamp">{`${head} · ${iso(now)}${tail}`}</span>;
}
