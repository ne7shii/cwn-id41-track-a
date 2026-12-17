/** build-stamp ทุกหน้า (B07 · DESIGN §7.4) · server component */
import { buildStampText } from './server/build-stamp';

export default function BuildStamp() {
  return (
    <footer className="site-footer">
      <span data-testid="build-stamp">{buildStampText()}</span>
    </footer>
  );
}
