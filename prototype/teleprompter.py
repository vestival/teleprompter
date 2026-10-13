#!/usr/bin/env python3
"""Local teleprompter. Reads video scripts from markdown, serves a prompter page.

Run:  python3 teleprompter.py [dir ...]   (default: SRA video scripts)  -> http://localhost:8765
A video = heading `## ID. Title` or `### ID. Title` (CMP-02, L1, S3 ...). Spoken text = `> ` quote lines.
The long demo file has no ID headings: its `## Script` section is served as CMP-01.
"""
import json, re, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = 8765
HERE = Path(__file__).parent
DEFAULT_DIRS = [HERE.parent / "SRA" / "content" / "video"]
HEAD = re.compile(r"^(#{2,4}) (.*)$")
ID_HEAD = re.compile(r"^#{2,3} ([A-Z]+-?\d+)\. (.+)$")


def parse_file(path):
    """Return [{id,title,file,blocks}]; blocks = {t:'say'|'cue', text}."""
    lines = path.read_text(encoding="utf-8").splitlines()
    demo = "demo-video-script" in path.name
    out, cur, level = [], None, 0
    for line in lines:
        h = HEAD.match(line)
        if h:
            lvl = len(h.group(1))
            m = ID_HEAD.match(line)
            if m:
                cur = {"id": m.group(1), "title": m.group(2), "file": path.name, "blocks": []}
                out.append(cur); level = lvl; continue
            if demo and h.group(2) == "Script":
                cur = {"id": "CMP-01", "title": "SRA long-form demo", "file": path.name, "blocks": []}
                out.append(cur); level = lvl; continue
            if cur and lvl <= level:
                cur = None
            elif cur:
                cur["blocks"].append({"t": "cue", "text": h.group(2)})
            continue
        if not cur or not line.strip():
            continue
        if line.startswith(">"):
            text = line.lstrip("> ").strip().strip('"“”')
            if text:
                cur["blocks"].append({"t": "say", "text": text})
        elif re.match(r"^\*\*\d+:\d+", line) or (cur["blocks"] and not line.startswith(("|", "-", "*", "#"))):
            cur["blocks"].append({"t": "cue", "text": line.replace("**", "")})
    return [v for v in out if any(b["t"] == "say" for b in v["blocks"])]


def scan(dirs):
    vids = {}
    for d in dirs:
        for p in sorted(Path(d).rglob("*.md")):
            if "_archive" in p.parts:
                continue
            for v in parse_file(p):
                vids[v["id"]] = v  # later file wins on duplicate id
    return list(vids.values())


class H(BaseHTTPRequestHandler):
    dirs = DEFAULT_DIRS

    def do_GET(self):
        if self.path == "/api/videos":
            body, ctype = json.dumps(scan(self.dirs)).encode(), "application/json"
        else:
            body, ctype = (HERE / "index.html").read_bytes(), "text/html; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--check"]
    if args:
        H.dirs = [Path(a) for a in args]
    if "--check" in sys.argv:  # self-check: parse and list
        for i, v in enumerate(scan(H.dirs), 1):
            print(i, v["id"], v["title"], sum(b["t"] == "say" for b in v["blocks"]))
        sys.exit()
    print(f"Teleprompter: http://localhost:{PORT}")
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
