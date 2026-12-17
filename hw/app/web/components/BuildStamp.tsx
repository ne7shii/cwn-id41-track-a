/** build-stamp ทุกหน้า (B07 · DESIGN §7.4) · README §4: เวลา UTC ปัจจุบันของเซิร์ฟเวอร์ เดินทุกวินาที */
import { buildStampParts } from './server/build-stamp';
import LiveStamp from './LiveStamp';

export default function BuildStamp() {
  const { head, tail } = buildStampParts();
  return (
    <footer className="site-footer">
      <LiveStamp head={head} tail={tail} serverNow={Date.now()} />
    </footer>
  );
}
