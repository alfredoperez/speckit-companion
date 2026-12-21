import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("tally", Path(__file__).with_name("subagent-tally.py"))
tally = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tally)


def entry(kind, *content):
    return {"type": kind, "message": {"content": list(content)}}


def skill(id, name):
    return {"type": "tool_use", "id": id, "name": "Skill", "input": {"skill": name}}


def agent(id, description):
    return {"type": "tool_use", "id": id, "name": "Agent", "input": {"description": description, "prompt": ""}}


class CompactedTranscript(unittest.TestCase):
    def test_replayed_entries_are_not_counted_twice(self):
        before = [
            entry("user", {"type": "text", "text": "<command-name>/speckit-companion-auto</command-name>"}),
            entry("assistant", skill("t1", "speckit-companion-specify")),
            entry("assistant", agent("t2", "read area A")),
        ]
        # Compaction replays the earlier turns as request blobs, then the run goes on.
        replay = {"type": "api-request-blob", "message": before[-1]["message"]}
        after = [entry("assistant", agent("t3", "read area B"))]
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "s.jsonl"
            path.write_text("\n".join(json.dumps(e) for e in [*before, replay, *after]))
            got = tally.dispatched(path)
        self.assertEqual(got["specify"], [("worker", "read area A"), ("worker", "read area B")])


if __name__ == "__main__":
    unittest.main()
