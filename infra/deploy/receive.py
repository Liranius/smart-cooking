#!/usr/bin/python3
"""Receive the two original GitHub artifact ZIPs over a forced SSH command."""
import fcntl
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

REPO = "Liranius/smart-cooking"
API = f"https://api.github.com/repos/{REPO}"
BASE = Path("/opt/smart-cooking")
RELEASES = BASE / "releases"
TOOLS = Path(__file__).resolve().parent
STREAM = sys.stdin.buffer


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "smart-cooking-release"})
    with urllib.request.urlopen(request, timeout=20) as response:
        return response.read()


def check_main(sha):
    if json.loads(fetch(f"{API}/branches/main"))["commit"]["sha"] != sha:
        raise ValueError("Release no longer matches main")


def receive_archive(release, item):
    size = item["size_in_bytes"]
    if not 0 < size <= 128 * 1024 * 1024:
        raise ValueError("Unexpected artifact size")
    archive = release / (item["name"] + ".zip")
    digest = hashlib.sha256()
    with archive.open("xb") as target:
        remaining = size
        while remaining:
            chunk = STREAM.read(min(remaining, 1024 * 1024))
            if not chunk:
                raise ValueError("Incomplete artifact")
            target.write(chunk)
            digest.update(chunk)
            remaining -= len(chunk)
    if item["digest"] != "sha256:" + digest.hexdigest():
        raise ValueError("GitHub artifact digest mismatch")


def already_live(release, identity):
    record = BASE / "deployed.json"
    if not record.exists() or json.loads(record.read_text()) != identity:
        return False
    with zipfile.ZipFile(release / "web-dist.zip") as archive:
        expected = archive.read("index.html")
    try:
        return (fetch("https://www.liranius.com/smart-cooking/login") == expected
                and json.loads(fetch("http://127.0.0.1:3001/health"))["status"] == "ok")
    except (OSError, ValueError, KeyError):
        return False


def prepare(release):
    # Only files from the verified Web ZIP are served. Never follow archive links.
    web = release / "web"
    with zipfile.ZipFile(release / "web-dist.zip") as archive:
        if "index.html" not in archive.namelist():
            raise ValueError("Missing web entrypoint")
        archive.extractall(web)
    with zipfile.ZipFile(release / "api-dist.zip") as archive:
        with archive.open("api.tar.gz") as src, (release / "api.tar.gz").open("xb") as dst:
            shutil.copyfileobj(src, dst)
    api = release / "api"
    api.mkdir()
    shutil.chown(api, user="smart-cooking", group="smart-cooking")
    # Both extraction and dependency lifecycle scripts run without host privileges.
    env = dict(os.environ, HOME="/var/lib/smart-cooking", CI="true")
    local_runtime = BASE / "runtime/bin"
    env["PATH"] = f"{local_runtime}:/usr/local/bin:/usr/bin:/bin"
    for command in (
        ["tar", "-xzf", str(release / "api.tar.gz"), "--no-same-owner"],
        ["bash", "infra/deploy/prepare-api.sh"],
        ["node", str(TOOLS / "check-api.mjs"), str(api)],
        ["ln", "-s", "/etc/smart-cooking/production.env", ".env"],
    ):
        subprocess.run(["/usr/sbin/runuser", "-u", "smart-cooking", "--", *command],
                       cwd=api, env=env, check=True)


def main():
    run_id = STREAM.readline(32)
    if not re.fullmatch(rb"[1-9][0-9]{0,19}\n", run_id):
        raise ValueError("Invalid CI run id")
    run_id = run_id.decode().strip()
    run_url = f"{API}/actions/runs/{run_id}"
    run = json.loads(fetch(run_url))
    sha = run["head_sha"]
    if not (run["head_repository"]["full_name"] == REPO and run["event"] == "push"
            and run["path"] == ".github/workflows/ci.yml" and run["head_branch"] == "main"
            and run["conclusion"] == "success" and re.fullmatch(r"[0-9a-f]{40}|[0-9a-f]{64}", sha)):
        raise ValueError("Expected a successful main push CI run")
    check_main(sha)
    items = json.loads(fetch(run_url + "/artifacts"))["artifacts"]
    os.umask(0o022)
    with (RELEASES / ".publish.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        release = Path(tempfile.mkdtemp(prefix=f"ci-{run_id}-", dir=RELEASES))
        try:
            identity = {"commit": sha, "run_id": run_id}
            for name in ("web-dist", "api-dist"):
                item, = [i for i in items if i["name"] == name and not i["expired"]]
                receive_archive(release, item)
                identity[name] = item["digest"]
            if STREAM.read(1):
                raise ValueError("Unexpected trailing release data")
            if already_live(release, identity):
                shutil.rmtree(release)
                print(f"CI {run_id} already deployed and healthy", flush=True)
                return
            # The privileged Nginx snippet is sourced directly from the checked commit.
            snippet = fetch(f"https://raw.githubusercontent.com/{REPO}/{sha}/infra/nginx/smart-cooking.conf")
            (release / "smart-cooking.conf").write_bytes(snippet)
            release.chmod(0o755)
            prepare(release)
            check_main(sha)
            subprocess.run(["bash", str(TOOLS / "remote-apply.sh"), str(release), sha], check=True)
            pending = BASE / ".deployed.json.tmp"
            pending.write_text(json.dumps(identity) + "\n")
            pending.replace(BASE / "deployed.json")
        except BaseException:
            if not (release / ".activating").exists() and not (release / ".published").exists():
                shutil.rmtree(release)
            raise
        completed = sorted((d for d in RELEASES.glob("ci-*") if (d / ".published").is_file()),
                           key=lambda d: (d / ".published").stat().st_mtime_ns, reverse=True)
        for expired in completed[3:]:
            shutil.rmtree(expired)
    print(f"Published main {sha} from CI {run_id}", flush=True)


if __name__ == "__main__":
    main()
