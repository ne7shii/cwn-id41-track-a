# BloodCount timelapse

Run the server on the GPU host with Python 3. Export NONCE and use the
whole instance hourly USD rate and actual rental start in Unix seconds.
Missing values show a dash. Cost assumes a constant rate.

    python3 dashboard/server.py --hourly "$HOURLY_USD" --started "$START_UNIX"

On the workstation, keep this tunnel open using a key-authenticated SSH
alias named gpu. Open http://127.0.0.1:7860/ to monitor.

    ssh -N -L 127.0.0.1:7860:127.0.0.1:7860 gpu

Use a private Vast.ai Playwright storage state outside the repository.
Start each command when ~/hw/PHASE on the host matches the phase.
Check the first frame for the instance label. Exact matching can omit
fields when Vast changes its layout.

    python3 -m pip install playwright
    python3 -m playwright install chromium
    python3 dashboard/capture.py train --ssh gpu --storage-state "$VAST_STATE"
    python3 dashboard/capture.py eval --ssh gpu --storage-state "$VAST_STATE"

Capture stops on a phase change or after 180 frames. Each JPEG goes
directly to the recorder host over SSH. For local tests omit both flags
to write under the current home directory without the Instances screenshot.
Use --count 1 for a single frame.

Before teardown run bash dashboard/make_mp4.sh on the GPU host with ffmpeg
and libx264 installed. It writes train.mp4 and eval.mp4 under
~/evidence/evidence/live/timelapse/. Pass train or eval to encode one phase.
