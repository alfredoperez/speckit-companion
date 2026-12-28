"""The shell steps of the workflow file, and what the file passes between them."""
import importlib, json, os, subprocess, sys, tempfile, unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "status-context.py"


class TheRunKnowsWhereItStands(unittest.TestCase):
    """The shell steps between the commands: where the spec is, what is left to run, whether to go round again."""

    WORDS = "Add a thing"

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve() / "app"
        self.root.mkdir()
        self._git("init", "-q")
        self.spec = self._spec(self.root, "001-thing", size="normal", request=self.WORDS)

    def _git(self, *args):
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *args], cwd=self.root, check=True,
                       capture_output=True)

    def _spec(self, checkout, name, text="# Thing\n", **record):
        folder = checkout / "specs" / name
        folder.mkdir(parents=True)
        (checkout / ".specify").mkdir(exist_ok=True)
        (checkout / ".specify" / "feature.json").write_text(json.dumps({"feature_directory": f"specs/{name}"}))
        if text:
            (folder / "spec.md").write_text(text)
        self._record(folder, history=[], **record)
        return folder

    def _record(self, folder, **record):
        path = folder / ".spec-context.json"
        path.write_text(json.dumps({**(json.loads(path.read_text()) if path.exists() else {}), **record}))

    def _ask(self, what, *args, request=WORDS):
        return subprocess.run([sys.executable, str(SCRIPT.with_name("workflow-state.py")), what, *args], cwd=self.root,
                              capture_output=True, text=True, env={**os.environ, "COMPANION_REQUEST": request})

    def _json(self, what, *args):
        r = self._ask(what, *args)
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout)

    def test_an_open_question_stops_the_run_until_it_is_answered(self):
        (self.spec / "spec.md").write_text("# Thing\n[NEEDS CLARIFICATION: Which colour?]\n")
        r = self._ask("answered")
        self.assertEqual(r.returncode, 1)
        self.assertIn("Which colour?", r.stderr)
        (self.spec / "spec.md").write_text("# Thing\nBlue.\n")
        self.assertEqual(self._ask("answered").returncode, 0)

    def test_a_specify_that_asked_before_drafting_stops_the_run_too(self):
        (self.spec / "spec.md").unlink()
        self._record(self.spec, concerns=[{"note": "Asked first: Which page?"}])
        self.assertIn("Which page?", self._ask("answered").stderr)

    def test_a_pointer_left_on_another_spec_is_not_this_run_s(self):
        for status in ("completed", "planned"):
            self._record(self.spec, status=status, request="Something else")
            r = self._ask("answered")
            self.assertEqual(r.returncode, 1, status)
            self.assertIn("Specify made no spec folder", r.stderr)

    def test_the_shipped_routing_and_the_project_s_own(self):
        self.assertEqual([self._json("place")[s] for s in ("plan", "tasks")], [True, True])
        self._record(self.spec, size="simple")
        self.assertEqual([self._json("place")[s] for s in ("plan", "tasks")], [False, False])
        config = self.root / ".specify" / "companion.yml"
        rule = "commands:\n  specify:\n    decisions:\n      classify-size:\n        simple:\n          folds: [{}]\n"
        for folds, left in (("", ["plan", "tasks"]), ("plan", ["tasks"]), ("tasks", ["plan", "tasks"])):
            config.write_text(rule.format(folds))
            self.assertEqual([s for s in ("plan", "tasks") if self._json("place")[s]], left, folds)
        self.assertEqual(self._ask("route").stdout, "[companion] Next: plan, tasks, implement\n")

    def test_the_routes_it_ships_with_are_the_ones_the_step_declares(self):
        sys.path.insert(0, str(SCRIPT.parent))
        import decision_routes
        state = importlib.import_module("workflow-state")
        declared = decision_routes.decisions_for("specify", str(SCRIPT.parents[1] / "nodes"))[0]["verdicts"]
        self.assertEqual({v["name"]: {k: v[k] for k in ("folds", "warns") if v[k]} for v in declared}, state.SHIPPED_ROUTES)

    def test_a_spec_with_no_size_runs_plan_and_tasks(self):
        self._record(self.spec)
        self.assertEqual([self._json("place")[s] for s in ("plan", "tasks")], [True, True])

    def test_a_step_already_recorded_is_not_run_again(self):
        done = [{"step": s, "substep": None, "kind": "complete", "by": "ai", "at": "2026-12-25T10:00:00Z"} for s in ("plan", "tasks")]
        self._record(self.spec, history=done)
        self.assertEqual([self._json("place")[s] for s in ("plan", "tasks")], [False, False])

    def test_a_spec_in_its_own_worktree_is_found_and_named_by_its_full_path(self):
        self._record(self.spec, status="completed", request="An older thing")
        self._git("commit", "-q", "--allow-empty", "-m", "x")
        tree = self.root.parent / "app-002-thing"
        self._git("worktree", "add", "-q", str(tree))
        made = self._spec(tree, "002-thing", size="normal", request=self.WORDS + "\n")
        place = self._json("place")
        self.assertEqual(place["dir"], str(made))
        self.assertIn(f"change into {tree} ", place["args"])

    def test_a_project_in_a_subfolder_is_found_in_its_worktree(self):
        app = self.root / "packages" / "web"
        self._spec(app, "001-old", status="completed", request="An older thing")
        self._git("commit", "-q", "--allow-empty", "-m", "x")
        tree = self.root.parent / "app-002-thing"
        self._git("worktree", "add", "-q", str(tree))
        made = self._spec(tree / "packages" / "web", "002-thing", size="normal", request=self.WORDS)
        r = subprocess.run([sys.executable, str(SCRIPT.with_name("workflow-state.py")), "place"], cwd=app,
                           capture_output=True, text=True, env={**os.environ, "COMPANION_REQUEST": self.WORDS})
        self.assertEqual(json.loads(r.stdout)["dir"], str(made), r.stderr)

    def test_the_loop_goes_round_while_tasks_are_open(self):
        tasks = self.spec / "tasks.md"
        for box, status, want in ((" ", "implemented", (True, True)), ("x", "implemented", (True, False)),
                                  ("x", "completed", (False, False))):
            tasks.write_text(f"- [{box}] **T001** a\n")
            self._record(self.spec, status=status)
            now = self._json("state")
            self.assertEqual((now["converge"], now["again"]), want)

    def test_converge_is_skipped_when_only_a_person_s_check_is_open(self):
        (self.spec / "tasks.md").write_text("- [x] **T001** a\n")
        (self.spec / "verify.md").write_text("# Verify by hand: x\n\n- [ ] **Do:** a\n")
        self._record(self.spec, status="implemented", requirements_check={"ran": "worker", "found": 0})
        self.assertFalse(self._json("state")["converge"])

    def test_tasks_nobody_built_become_a_concern(self):
        (self.spec / "tasks.md").write_text("- [ ] **T001** a\n")
        self._record(self.spec, status="implemented")
        self._json("finish")
        noted = json.loads((self.spec / ".spec-context.json").read_text())["concerns"]
        self.assertEqual([c["note"] for c in noted], ["Still open after two rounds: T001"])


class AnOpenPlanQuestionStopsTheEngine(unittest.TestCase):

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.spec = self.root / "specs" / "001-x"
        self.spec.mkdir(parents=True)

    def _run(self, plan=None):
        if plan is not None:
            (self.spec / "plan.md").write_text(plan, encoding="utf-8")
        return subprocess.run([sys.executable, str(SCRIPT), "--plan-answered", "--feature-dir", "specs/001-x"],
                              cwd=self.root, capture_output=True, text=True)

    def test_an_unanswered_decide_line_fails_with_the_question(self):
        for line in ("Decide: [NEEDS CLARIFICATION: Keep the label?]", "- **Decide:** [NEEDS CLARIFICATION: Keep the label?] No tasks."):
            r = self._run(f"# Plan\n\n{line}\n")
            self.assertEqual(r.returncode, 1, line)
            self.assertIn("Keep the label?", r.stderr)

    def test_the_question_plan_asks_about_a_broken_rule_stops_it(self):
        node = (SCRIPT.parents[1] / "nodes" / "plan" / "constitution-check.md").read_text(encoding="utf-8")
        line = next(l.strip() for l in node.splitlines() if l.strip().startswith("Decide: ["))
        r = self._run(f"# Plan\n\n## Decisions needed\n\n{line}\n")
        self.assertEqual(r.returncode, 1)
        self.assertIn("Follow the rule or make an exception?", r.stderr)

    def test_anything_else_passes(self):
        for plan in (None, "# Plan\n\nDecide: none\n", "# Plan\n\nDecide: keep it\n\nNo [NEEDS CLARIFICATION] left.\n"):
            self.assertEqual(self._run(plan).returncode, 0, plan)

    def test_the_run_checks_it_right_after_the_plan_gate(self):
        sys.path.insert(0, str(SCRIPT.parent))
        import companion_config as cc
        wf = cc.load_yaml((SCRIPT.parents[1] / "workflows" / "speckit-companion.workflow.yml").read_text())
        ids = [s["id"] for s in next(s for s in wf["steps"] if s["id"] == "planning")["then"]]
        self.assertEqual(ids[ids.index("review-plan") + 1], "plan-answered")


class EngineRunStoresTheUsersWords(unittest.TestCase):
    """The Overview quotes the stored request, so the engine's step marker must not land in it."""

    WORDS = "Let a todo carry an optional note (shown under its title)."

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        (self.root / "specs" / "001-x").mkdir(parents=True)
        subprocess.run(["git", "init", "-q", "."], cwd=self.root, check=True)

    def _specify_args(self):
        sys.path.insert(0, str(SCRIPT.parent))
        import companion_config as cc
        wf = cc.load_yaml((SCRIPT.parents[1] / "workflows" / "speckit-companion.workflow.yml").read_text())
        args = next(s for s in wf["steps"] if s["id"] == "specify")["input"]["args"]
        return args.replace("{{ inputs.spec }}", self.WORDS)

    def test_the_stored_request_is_exactly_what_the_user_typed(self):
        args = self._specify_args()
        self.assertNotEqual(args, self.WORDS, "the workflow no longer marks its steps; this test guards nothing")
        subprocess.run([sys.executable, str(SCRIPT.parent / "write-context.py"), "--feature-dir", "specs/001-x",
                        "--request", "-"], cwd=self.root, input=args, capture_output=True, text=True, check=True)
        stored = json.loads((self.root / "specs" / "001-x" / ".spec-context.json").read_text())["request"]
        self.assertEqual(stored, self.WORDS)


if __name__ == "__main__":
    unittest.main()
