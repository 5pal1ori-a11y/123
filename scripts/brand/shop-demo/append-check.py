#!/usr/bin/env python3
"""
코드 확인 · 계정 정보 장면을 예전 시연 영상에서 잘라 새 녹화 뒤에 붙인다.
(코드 확인 페이지는 다른 서버라, 그 서버가 꺼져 있을 때는 직접 녹화할 수 없다)

  python3 append-check.py <녹화폴더> <예전영상.mp4>
  NO_CHECK_ZOOM=1 node render-desktop.mjs <녹화폴더>
"""
import json
import subprocess
import sys
from pathlib import Path

cap, video = Path(sys.argv[1]), sys.argv[2]
# (장면 이름, 영상 시작 초, 끝 초)
PARTS = [("check", 46.3, 50.0), ("account", 51.45, 57.0)]
FPS = 30
tl = json.loads((cap / "timeline.json").read_text())
tl["frames"] = [f for f in tl["frames"] if not f["file"].startswith("tail")]
marks = [m for m in tl["marks"] if m["name"] not in ("check", "account")]
t = next(m["t"] for m in marks if m["name"] == "end")
if "contentEnd" in tl:
    t = tl["contentEnd"]
tl["contentEnd"] = t
for name, a, b in PARTS:
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-ss", str(a), "-t", str(b - a), "-i", video, "-vf",
         f"fps={FPS},crop=1466:825:227:200,scale=1920:1080:flags=lanczos", "-q:v", "2", str(cap / "frames" / f"tail-{name}-%04d.jpg")],
        check=True,
    )
    marks.append({"name": name, "t": t})
    for i, f in enumerate(sorted((cap / "frames").glob(f"tail-{name}-*.jpg"))):
        tl["frames"].append({"t": round(t + i * 1000 / FPS), "file": f.name})
    t = round(t + (b - a) * 1000)
next(m for m in marks if m["name"] == "end")["t"] = t
tl["marks"] = marks
(cap / "timeline.json").write_text(json.dumps(tl))
print("appended, end", t)
