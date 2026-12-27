#!/usr/bin/env python3
"""Tests for the release-archive packing list.

Guards the packaging contract: the declared RUNTIME_SCRIPTS must equal the closure
independently derived from the shipped command bodies, every script must carry an
explicit ship / don't-ship decision, and the derivation must follow indirect
dependencies rather than only the scripts a command names outright.

Stdlib `unittest` only (runs under pytest too), so the existing CI discover sweep
picks it up.
"""
from __future__ import annotations

import importlib.util
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

SCRIPTS = Path(__file__).resolve().parent.parent / "scripts"

_spec = importlib.util.spec_from_file_location("package_manifest", SCRIPTS / "package-manifest.py")
pm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(pm)


def scripts_on_disk() -> set[str]:
    return {f for f in os.listdir(SCRIPTS) if f.endswith(".py")}


class TestPackingList(unittest.TestCase):
    def test_gate_passes_on_the_real_repo(self):
        problems = pm.check()
        self.assertEqual(problems, [], "packaging gate found problems:\n" + "\n".join(problems))

    def test_declared_list_equals_the_derived_closure(self):
        self.assertEqual(pm.derive_closure(), set(pm.RUNTIME_SCRIPTS))

    def test_every_declared_script_exists_on_disk(self):
        for script in pm.RUNTIME_SCRIPTS:
            self.assertTrue((SCRIPTS / script).exists(), f"{script} is declared but absent")

    def test_runtime_and_build_only_are_disjoint(self):
        self.assertEqual(pm.RUNTIME_SCRIPTS & pm.BUILD_ONLY, frozenset())

    def test_every_script_has_a_shipping_decision(self):
        unclassified = scripts_on_disk() - set(pm.RUNTIME_SCRIPTS) - set(pm.BUILD_ONLY)
        self.assertEqual(unclassified, set(), f"scripts with no ship decision: {sorted(unclassified)}")


class TestNoLivingSurface(unittest.TestCase):
    """FR-001: the manifest ships no living spec command and no living spec tag."""

    def _manifest(self):
        text = (SCRIPTS.parent / "extension.yml").read_text(encoding="utf-8")
        import sys
        sys.path.insert(0, str(SCRIPTS))
        import companion_config as cc
        return cc.load_yaml(text)

    def test_no_command_is_a_living_command(self):
        names = [c["name"] for c in self._manifest()["provides"]["commands"]]
        self.assertEqual([n for n in names if "living" in n], [])

    def test_no_tag_names_living_specs_or_drift(self):
        tags = self._manifest()["tags"]
        self.assertEqual([t for t in tags if "living" in t or t == "drift"], [])


class TestClosureDerivation(unittest.TestCase):
    def test_indirect_dependencies_are_reached(self):
        """companion_config.py is named by no command — only the resolver imports it."""
        self.assertNotIn("companion_config.py", pm.direct_refs())
        self.assertIn("companion_config.py", pm.derive_closure())

    def test_the_previously_missing_scripts_are_in_the_closure(self):
        for script in (
            "companion_config.py",
            "capture.py",
        ):
            self.assertIn(script, pm.derive_closure())

    def test_build_only_scripts_stay_out_of_the_closure(self):
        self.assertEqual(pm.derive_closure() & set(pm.BUILD_ONLY), set())

    def test_every_script_a_command_names_actually_exists(self):
        missing = pm.direct_refs() - scripts_on_disk()
        self.assertEqual(missing, set(), f"commands call scripts that do not exist: {sorted(missing)}")

    def test_stdlib_imports_are_not_mistaken_for_siblings(self):
        deps = pm.sibling_deps("write-context.py", scripts_on_disk())
        self.assertNotIn("os.py", deps)
        self.assertNotIn("json.py", deps)

    def test_the_builder_closure_reaches_an_importlib_loaded_sibling(self):
        self.assertIn("assemble_nodes.py", pm.vsix_closure())


class TestGateFailsOnDrift(unittest.TestCase):
    """Each case simulates one real regression and asserts check() names it."""

    def assertProblem(self, problems: list[str], needle: str):
        self.assertTrue(
            any(needle in p for p in problems),
            f"expected a problem matching {needle!r}, got: {problems}",
        )

    def test_a_reachable_script_left_out_of_the_list_fails(self):
        short = frozenset(pm.RUNTIME_SCRIPTS - {"companion_config.py"})
        with mock.patch.object(pm, "RUNTIME_SCRIPTS", short):
            self.assertProblem(pm.check(), "needed but not packaged: companion_config.py")

    def test_a_packaged_script_nothing_reaches_fails(self):
        padded = frozenset(pm.RUNTIME_SCRIPTS | {"check_shape_parity.py"})
        with mock.patch.object(pm, "RUNTIME_SCRIPTS", padded):
            self.assertProblem(pm.check(), "packaged but unreachable: check_shape_parity.py")

    def test_a_declared_script_that_does_not_exist_fails(self):
        padded = frozenset(pm.RUNTIME_SCRIPTS | {"ghost.py"})
        with mock.patch.object(pm, "RUNTIME_SCRIPTS", padded):
            self.assertProblem(pm.check(), "declared but absent: ghost.py")

    def test_a_new_script_with_no_shipping_decision_fails(self):
        with mock.patch.object(pm, "BUILD_ONLY", frozenset(pm.BUILD_ONLY - {"check_shape_parity.py"})):
            self.assertProblem(pm.check(), "unclassified: check_shape_parity.py")

    def test_a_command_calling_a_script_that_does_not_exist_fails(self):
        refs = pm.direct_refs() | {"ghost.py"}
        with mock.patch.object(pm, "direct_refs", lambda: refs):
            self.assertProblem(pm.check(), "referenced but missing: ghost.py")

    def test_a_command_file_the_manifest_declares_but_disk_lacks_fails(self):
        declared = pm.declared_command_files() + [str(SCRIPTS.parent / "commands" / "gone.md")]
        with mock.patch.object(pm, "declared_command_files", lambda: declared):
            self.assertProblem(pm.check(), "command file absent: " + os.path.join("commands", "gone.md"))

    def test_a_negation_removed_from_vscodeignore_is_stripped_from_the_vsix(self):
        widened = frozenset(pm.vsix_closure() | {"ghost-sibling.py"})
        with mock.patch.object(pm, "vsix_closure", lambda: widened):
            self.assertProblem(pm.check(), "stripped from the .vsix: ghost-sibling.py")

    def test_a_script_an_attachable_part_names_is_allowed_into_the_vsix(self):
        """Parts ship in the .vsix, so a script a part names has to ship with them."""
        negated = {
            line[len(pm.VSIX_ROOT) + 1:].strip()
            for line in (Path(__file__).resolve().parents[3] / ".vscodeignore").read_text().splitlines()
            if line.strip().startswith("!" + pm.VSIX_ROOT)
        }
        for script in sorted(pm.part_refs()):
            self.assertIn(script, pm.vsix_closure(), f"{script} is named by a part but not a .vsix entry point")
            self.assertIn(script, negated, f"{script} is named by a part but .vscodeignore strips it")

    def test_the_plan_block_scripts_ship(self):
        for script in ("check_plan.py", "plan-blocks.py"):
            self.assertIn(script, pm.RUNTIME_SCRIPTS)
            self.assertIn(script, pm.vsix_closure())

    def test_a_script_a_shipped_node_names_ships_with_it(self):
        self.assertIn("plan-blocks.py", pm.node_refs())
        for script in sorted(pm.node_refs()):
            self.assertIn(script, pm.RUNTIME_SCRIPTS, f"{script} is named by a node but not shipped")

    def test_a_negation_with_no_closure_entry_is_whitelisted_but_unreachable(self):
        narrowed = frozenset(pm.vsix_closure() - {"write-context.py"})
        with mock.patch.object(pm, "vsix_closure", lambda: narrowed):
            self.assertProblem(pm.check(), "whitelisted but unreachable: write-context.py")

    def test_copy_to_refuses_to_build_from_a_failing_list(self):
        short = frozenset(pm.RUNTIME_SCRIPTS - {"companion_config.py"})
        with tempfile.TemporaryDirectory() as tmp:
            dest = os.path.join(tmp, "scripts")
            with mock.patch.object(pm, "RUNTIME_SCRIPTS", short):
                self.assertEqual(pm._copy_to(dest), 1)
            self.assertFalse(os.path.exists(dest), "a failing list must not produce an archive")

    def test_copy_to_fills_the_archive_from_the_list(self):
        with tempfile.TemporaryDirectory() as tmp:
            dest = os.path.join(tmp, "scripts")
            self.assertEqual(pm._copy_to(dest), 0)
            self.assertEqual(set(os.listdir(dest)), set(pm.RUNTIME_SCRIPTS))

    def test_copy_to_ships_the_parts_the_plan_step_reads(self):
        with tempfile.TemporaryDirectory() as tmp:
            dest = os.path.join(tmp, "scripts")
            self.assertEqual(pm._copy_to(dest), 0)
            shipped = set(os.listdir(os.path.join(tmp, "presets", "_parts")))
            self.assertEqual(shipped, pm.plan_block_parts())

    def test_a_part_the_plan_step_reads_but_the_list_misses_fails_the_check(self):
        short = frozenset(pm.RUNTIME_PARTS - {"call-paths.md"})
        with mock.patch.object(pm, "RUNTIME_PARTS", short):
            self.assertProblem(pm.check(), "part read but not packaged: call-paths.md")


class TestCopyToLeavesExactlyTheList(unittest.TestCase):
    """The archive must carry the packing list and nothing else, however dest arrived."""

    def test_a_stray_script_in_the_destination_does_not_survive(self):
        with tempfile.TemporaryDirectory() as tmp:
            dest = Path(tmp) / "scripts"
            dest.mkdir()
            (dest / "build-commands.py").write_text("# leftover from a prior run\n")
            (dest / "write-context.py").write_text("# stale copy\n")

            self.assertEqual(pm._copy_to(str(dest)), 0)

            self.assertEqual(set(os.listdir(dest)), set(pm.RUNTIME_SCRIPTS))
            self.assertFalse((dest / "build-commands.py").exists())
            self.assertEqual(
                (dest / "write-context.py").read_text(),
                (SCRIPTS / "write-context.py").read_text(),
                "a stale copy must be replaced by the current script",
            )

    def test_a_destination_holding_anything_but_scripts_is_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            dest = Path(tmp) / "not-an-archive"
            (dest / "nested").mkdir(parents=True)
            (dest / "notes.md").write_text("someone's work\n")

            self.assertEqual(pm._copy_to(str(dest)), 1)

            self.assertTrue((dest / "notes.md").exists())
            self.assertTrue((dest / "nested").is_dir())

    def test_the_source_scripts_directory_is_refused(self):
        before = scripts_on_disk()
        self.assertEqual(pm._copy_to(str(SCRIPTS)), 1)
        self.assertEqual(scripts_on_disk(), before)

    def test_a_destination_that_is_a_file_is_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            dest = Path(tmp) / "scripts"
            dest.write_text("not a directory\n")
            self.assertEqual(pm._copy_to(str(dest)), 1)
            self.assertTrue(dest.is_file())


if __name__ == "__main__":
    unittest.main()
