"""Capture the loopback dashboard locally or through an SSH port forward."""
import argparse
import base64
import inspect
import shlex
import subprocess
import time

from playwright.sync_api import sync_playwright


def store(phase, data):
    """Runs on the evidence host. Publish only complete files, without overwrites."""
    import os
    import tempfile
    from pathlib import Path

    directory = Path.home() / "evidence/evidence/live/timelapse/frames"
    directory.mkdir(parents=True, exist_ok=True)
    files = list(directory.glob("*.jpg"))
    number = 1 + max((int(p.stem[-4:]) for p in files if p.match(phase + "_[0-9][0-9][0-9][0-9].jpg")), default=0)
    if number > 180 or len(data) > 150000 or sum(p.stat().st_size for p in files) + len(data) > 30000000:
        raise SystemExit("Evidence frame or size limit reached")
    target = directory / f"{phase}_{number:04d}.jpg"
    with tempfile.NamedTemporaryFile(dir=directory, prefix=".pending-") as tmp:
        tmp.write(data)
        tmp.flush()
        os.link(tmp.name, target)
    print(target.name, len(data), flush=True)


def instance_image(page):
    # Reveal only exact, non-sensitive leaf values inside the selected instance.
    label = page.get_by_text("hw-41a-ycbr98", exact=True).first
    label.wait_for(timeout=8000)
    row = label.locator("xpath=ancestor::*[self::tr or @role='row' or self::article or contains(@class,'MuiCard-root')][1]")
    if not row.count():
        row = label.locator("../..")
    row.scroll_into_view_if_needed()
    clip = row.bounding_box()
    if not clip:
        raise RuntimeError("Instance row unavailable")
    row.evaluate(r"""root => {
      document.querySelectorAll("[data-bc-visible]").forEach(n=>n.removeAttribute("data-bc-visible"))
      for (const node of root.querySelectorAll('*')) {
        if (!node.childElementCount && /^(hw-41a-ycbr98|2\s*[x×]\s*(?:NVIDIA )?[A-Z0-9 -]{2,32}|\$[\d.]+\s*\/\s*(?:h|hr|hour)|(?:\d+[dhms]\s*)+)$/.test(node.textContent.trim()))
          node.setAttribute('data-bc-visible','1')
      }
    }""")
    return page.screenshot(clip=clip, timeout=3000, style="""
      * {visibility:hidden!important;background-image:none!important}
      *::before,*::after {content:none!important}
      input,textarea,iframe,svg,img,canvas,video {filter:blur(24px)!important;opacity:0!important}
      [data-bc-visible="1"] {visibility:visible!important;color:white!important;background:#132338!important}
      html,body {background:#132338!important}
    """)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("phase", choices=["train", "eval"])
    parser.add_argument("--ssh", help="SSH config alias for the GPU host (default local)")
    parser.add_argument("--storage-state", help="Private Vast.ai Playwright storage state on this machine")
    parser.add_argument("--count", type=int, default=180)
    args = parser.parse_args()
    if not 1 <= args.count <= 180:
        parser.error("count must be 1 to 180")
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
        vast = None
        if args.storage_state:
            vast = browser.new_page(storage_state=args.storage_state)
            vast.goto("https://cloud.vast.ai/instances/", wait_until="domcontentloaded")
        start = time.monotonic()
        image = None
        for index in range(args.count):
            time.sleep(max(0, start + index * 20 - time.monotonic()))
            if time.monotonic() - start >= 3600:
                break
            if vast:
                # Host fix (not agent): a Vast layout hiccup must not kill the timelapse; keep the last good panel.
                try:
                    image = instance_image(vast)
                except Exception as exc:  # noqa: BLE001
                    print(f"vast panel skipped: {type(exc).__name__}: {exc}"[:200], flush=True)
                    try:
                        vast.reload(wait_until="domcontentloaded", timeout=15000)
                    except Exception:  # noqa: BLE001
                        pass
            page.goto("http://127.0.0.1:7860/", timeout=8000)
            page.wait_for_selector("body[data-phase]", timeout=8000)
            if page.get_attribute("body", "data-phase") != args.phase:
                if not index:
                    raise SystemExit("Dashboard phase does not match requested phase")
                break
            if image:
                page.eval_on_selector("#vast", "(img,src)=>{img.src=src;return img.decode()}",
                                      "data:image/png;base64," + base64.b64encode(image).decode())
            data = page.screenshot(type="jpeg", quality=70)
            if args.ssh:
                program = inspect.getsource(store) + f"\nimport sys\nstore('{args.phase}',sys.stdin.buffer.read())"
                # Host fix: one slow ssh round-trip must not end the timelapse; retry once, then skip the frame.
                for attempt in (1, 2):
                    try:
                        subprocess.run(["ssh", "-oBatchMode=yes", "-oConnectTimeout=10", "--", args.ssh,
                                        "python3 -c " + shlex.quote(program)], input=data, check=True, timeout=30)
                        break
                    except (subprocess.TimeoutExpired, subprocess.CalledProcessError) as exc:
                        print(f"upload attempt {attempt} failed: {type(exc).__name__}", flush=True)
            else:
                store(args.phase, data)
        browser.close()


if __name__ == "__main__":
    main()
