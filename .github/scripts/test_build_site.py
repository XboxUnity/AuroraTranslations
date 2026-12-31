"""Tests for the check of the built site."""

import tempfile
import unittest
from pathlib import Path

import build_site

BASE = "https://example.org/Translations/"
PAGE = (
    '<link rel="icon" href="data:,"><link rel="stylesheet" href="./assets/page.css">'
    '<script type="module" src="./assets/page.js"></script>'
)
SITE = {
    "index.html": PAGE,
    "assets/page.css": "",
    "assets/page.js": "",
    "assets/core.wasm": "",
    "flags/sheet.png": "",
    "list.ini": f"[0.7]\r\nurl={BASE}0.7.ini\r\npath=Game:\\Media\\Locales\\\r\n",
    "0.7.ini": f"[sv-SE_Nils]\r\ntranslator=100% Nils\r\nurl={BASE}0.7/sv-SE_Nils.xzp\r\n",
    "translations.json": '{"usuallySame": {}, "translations": [{"version": "0.7", "folder": "sv-SE_Nils", "file": "sv-SE_Nils.xzp"}]}',
    "0.7/EN-US.xml": "",
    "0.7/sv-SE_Nils.xzp": "",
}


class CheckSite(unittest.TestCase):
    def problems(self, changes=None, removed=()):
        with tempfile.TemporaryDirectory() as folder:
            files = SITE | (changes or {})
            for name, content in files.items():
                if name in removed:
                    continue
                path = Path(folder, name)
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(content, encoding="utf-8", newline="")
            return build_site.check_site(Path(folder), BASE, ["0.7"], ["flags/sheet.png"])

    def test_a_complete_site_has_no_problems(self):
        self.assertEqual(self.problems(), [])

    def test_each_missing_file_is_named(self):
        for name in SITE:
            with self.subTest(name=name):
                expected = ".wasm" if name.endswith(".wasm") else name
                self.assertIn(expected, "\n".join(self.problems(removed=[name])))

    def test_the_web_list_names_each_file(self):
        content = '{"translations": [{"version": "0.2", "folder": "sv-SE_Nils", "file": "sv-SE_Nils.zip"}]}'
        problems = self.problems({"translations.json": content})
        self.assertIn("0.2/sv-SE_Nils.zip", "\n".join(problems))
        self.assertEqual(self.problems({"translations.json": content, "0.2/sv-SE_Nils.zip": ""}), [])

    def test_a_list_must_use_the_published_address(self):
        problems = self.problems({"list.ini": "[0.7]\r\nurl=https://elsewhere.org/0.7.ini\r\n"})
        self.assertIn("list.ini", "\n".join(problems))
        self.assertIn("https://elsewhere.org/0.7.ini", "\n".join(problems))

    def test_a_list_without_versions_is_refused(self):
        self.assertIn("list.ini", "\n".join(self.problems({"list.ini": ""})))

    def test_a_broken_list_is_named(self):
        self.assertIn("0.7.ini", "\n".join(self.problems({"0.7.ini": "no section"})))

    def test_a_version_without_packs_is_refused(self):
        self.assertIn("0.7.ini", "\n".join(self.problems({"0.7.ini": ""})))

    def test_the_web_list_must_have_translations(self):
        for content in ('{"translations": []}', '{"translations": {}}', "{}", "[]", '""', "3"):
            with self.subTest(content=content):
                self.assertIn("translations.json", "\n".join(self.problems({"translations.json": content})))


if __name__ == "__main__":
    unittest.main()
