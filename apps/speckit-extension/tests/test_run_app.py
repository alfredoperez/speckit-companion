#!/usr/bin/env python3
"""`run-app.py` starts a project's app, waits no longer than its limit, and leaves nothing behind."""
from __future__ import annotations

import http.server
import os
import re
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent.parent / "scripts" / "run-app.py"
SERVE = f'"{sys.executable}" -m http.server {{port}} --bind 127.0.0.1'


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def is_up(port: int) -> bool:
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", port)) == 0


@unittest.skipIf(os.name == "nt", "drives POSIX shells")
class RunApp(unittest.TestCase):
    def setUp(self) -> None:
        self.port = free_port()
        self.url = f"http://localhost:{self.port}"
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)

    def call(self, *args: str, limit: str | None = None) -> subprocess.CompletedProcess:
        """The script as a shell calls it; `limit` shortens one of its constants in a copy."""
        script = SCRIPT
        if limit:
            name = limit.split(" = ")[0]
            script = self.tmp / "run-app.py"
            script.write_text(re.sub(rf"^{name} = .*$", limit, SCRIPT.read_text(), flags=re.M))
        return subprocess.run([sys.executable, str(script), *args], capture_output=True, text=True, timeout=60,
                              env={**os.environ, "TMPDIR": str(self.tmp), "PYTHONPATH": str(SCRIPT.parent)})

    def start(self, run: str, **kw) -> subprocess.CompletedProcess:
        return self.call("start", "--run", run, "--url", self.url, **kw)

    def folder(self, done: subprocess.CompletedProcess) -> str:
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
        folder = done.stdout.split(" stop ")[1].strip()
        self.addCleanup(self.call, "stop", folder)
        return folder

    def test_it_starts_the_app_and_stops_all_of_it(self) -> None:
        # The shell is the parent and the server its child, as with `npm run dev`.
        folder = self.folder(self.start(f"echo hi; {SERVE.format(port=self.port)}; echo bye"))
        self.assertTrue(is_up(self.port))
        self.assertEqual(self.call("stop", folder).stdout, "Stopped.\n")
        self.assertFalse(is_up(self.port))
        self.assertFalse(Path(folder).exists())

    def test_a_command_that_fails_is_told_with_its_output(self) -> None:
        done = self.start("echo no such script; exit 3")
        self.assertEqual(done.returncode, 1)
        self.assertIn("Did not start: the start command ended", done.stdout)
        self.assertIn("no such script", done.stdout)

    def test_a_command_that_goes_to_the_background_leaves_nothing_running(self) -> None:
        done = self.start(f"(sleep 1; exec {SERVE.format(port=self.port)}) &")
        self.assertEqual(done.returncode, 1, done.stdout)
        time.sleep(1.5)
        self.assertFalse(is_up(self.port))

    def test_an_app_that_never_answers_is_given_up_and_stopped(self) -> None:
        mark = self.tmp / "alive"
        done = self.start(f"while :; do date > '{mark}'; sleep 0.1; done", limit="START_WAIT = 2")
        self.assertEqual(done.returncode, 1)
        self.assertIn("nothing answered", done.stdout)
        mark.unlink()
        time.sleep(0.5)
        self.assertFalse(mark.exists())

    def test_an_app_nobody_stops_ends_by_itself(self) -> None:
        folder = self.folder(self.start(SERVE.format(port=self.port), limit="LIFE = 2"))
        until = time.monotonic() + 15
        while Path(folder).exists() and time.monotonic() < until:
            time.sleep(0.2)
        self.assertFalse(is_up(self.port))
        self.assertFalse(Path(folder).exists())

    def test_a_server_already_running_is_used_and_left_alone(self) -> None:
        server = http.server.HTTPServer(("127.0.0.1", self.port), http.server.BaseHTTPRequestHandler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        mark = self.tmp / "ran"
        done = self.start(f"touch '{mark}'")
        self.assertEqual(done.returncode, 0)
        self.assertIn("Already running", done.stdout)
        self.assertNotIn("Stop it with", done.stdout)
        self.assertFalse(mark.exists())

    def test_an_address_on_another_machine_is_refused(self) -> None:
        mark = self.tmp / "ran"
        for url in ("http://192.0.2.1", "file:///etc/hosts", "localhost:3000", ""):
            done = self.call("start", "--run", f"touch '{mark}'", "--url", url)
            self.assertEqual(done.returncode, 1, url)
            self.assertIn("Did not start", done.stdout, url)
        self.assertFalse(mark.exists())

    def test_stop_touches_only_a_folder_start_made(self) -> None:
        (self.tmp / "app.log").write_text("mine")
        done = self.call("stop", str(self.tmp))
        self.assertEqual(done.returncode, 1)
        self.assertEqual([p.name for p in self.tmp.iterdir()], ["app.log"])


if __name__ == "__main__":
    unittest.main()
