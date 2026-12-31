"""Tests for taking in a translation from an issue, with sample event files.

    python .github/scripts/test_intake.py

The tool is taken from AURORA_LANG, or else from tool/target/debug.
"""

import base64
import hashlib
import html
import io
import json
import os
import re
import shutil
import subprocess
import tempfile
import unittest
import urllib.error
import urllib.request
import zlib
from pathlib import Path

import intake_common
import intake_changes
import intake_publish
import intake_read

REPOSITORY = Path(__file__).resolve().parents[2]
TOOL = os.environ.get("AURORA_LANG") or str(
    REPOSITORY / "tool/target/debug" / ("aurora-lang.exe" if os.name == "nt" else "aurora-lang")
)
ENGLISH = [("Main.Open", "Open"), ("DynamicStrings.IDS_LOCALE_VERSION", "0.7")]


def png_chunk(name, data):
    checksum = zlib.crc32(name + data).to_bytes(4, "big")
    return len(data).to_bytes(4, "big") + name + data + checksum


# A whole PNG of 64 by 64 without picture data, which is never decoded.
PNG = (
    b"\x89PNG\r\n\x1a\n"
    + png_chunk(b"IHDR", (64).to_bytes(4, "big") * 2 + bytes([8, 6, 0, 0, 0]))
    + png_chunk(b"IEND", b"")
)
FILE_URL = "https://github.com/user-attachments/files/1/translation.txt"
BRANCH = "translation/issue-12"
BOT = "github-actions[bot]"


def xml_of(texts):
    rows = "".join(f'<data name="{name}"><value>{value}</value></data>\n' for name, value in texts)
    return f"<root>\n{rows}</root>\n".encode()


def english_of(version):
    return [(name, version if value == "0.7" else value) for name, value in ENGLISH]


def shared(folder="sv-SE_Sopor", translator="Sopor", language="Swedish", translation="Oppna", version="0.7", flag=PNG):
    """The block the page makes, written here on its own as a check of the format."""
    fingerprint = hashlib.sha256()
    for part in (part for row in english_of(version) for part in row):
        fingerprint.update(len(part.encode()).to_bytes(8, "little") + part.encode())
    payload = {
        "folder": folder,
        "details": {
            "language": language,
            "displayName": "svenska",
            "code": "sv-SE",
            "translator": translator,
            "version": version,
        },
        "flag": base64.b64encode(flag).decode(),
        "english": base64.b64encode(fingerprint.digest()).decode(),
        "texts": [translation, None],
        "extra": [],
    }
    packed = zlib.compress(json.dumps(payload).encode())
    encoded = base64.encodebytes(hashlib.sha256(packed).digest() + packed).decode()
    return f"-----BEGIN AURORA TRANSLATION 1-----\n{encoded}-----END AURORA TRANSLATION-----\n"


def body_of(block):
    return f"### Translation\n\n```text\n{block}```\n"


def strings_of(*texts):
    """A strings.xml as the tool writes it."""
    rows = "".join(f'<data name="{name}"><value>{value}</value></data>\n' for name, value in texts)
    return f"<root>\n{rows}</root>\n".encode()


def details_of(**changes):
    return json.dumps({"translator": "Sopor"} | changes).encode() + b"\n"


class Versions(unittest.TestCase):
    def test_a_version_looks_as_the_tool_has_it(self):
        path = REPOSITORY / "tool/core/tests/data/versions.json"
        examples = json.loads(path.read_text(encoding="utf-8"))
        for version in examples["versions"]:
            self.assertTrue(intake_publish.is_version(version), repr(version))
        for other in examples["others"]:
            self.assertFalse(intake_publish.is_version(other), repr(other))


class Changes(unittest.TestCase):
    def table(self, before, now):
        return intake_changes.changes_table({"A": "English"}, {"A": before}, {"A": now}, "Swedish")

    def test_a_text_cannot_act_on_github(self):
        text = (
            "@someone fixes #5 GH-6 https://github.com/a/b/issues/8 www.example.org a@example.org\n\n"
            "</code></table><img src=x> ![a](http://x) `code` **bold** | &amp;"
        )
        table = self.table("x", text)
        self.assertIsNone(re.search(r"(?i)[@`!]|#\d|gh-\d|://|www\.|<img|\*", table), table)
        self.assertEqual(table.count("</table>"), 1)
        # A blank line would end the table.
        self.assertNotIn("\n\n", table[table.index("<table>") : table.index("</table>")])
        cells = re.findall(r"<code>(.*?)</code>", table)
        self.assertEqual(html.unescape(cells[-1].replace("<br>", "\n")), text)

    def test_what_cannot_be_seen_is_named(self):
        self.assertIn("U&#x2b;202E", self.table("x", "a\u202eb"))
        self.assertIn("empty", self.table("x", ""))
        self.assertIn("only spaces", self.table("x", " "))

    def test_a_change_of_only_the_line_endings_or_codes_is_none(self):
        before = intake_changes.texts_of(b'<data name="A"><value>a&#10;b\r\nc &amp;lt;</value></data>\r\n')
        now = intake_changes.texts_of(b'<data name="A"><value>a\nb\nc &amp;lt;</value></data>\n')
        self.assertEqual(now, {"A": "a\nb\nc &lt;"})
        self.assertEqual(intake_changes.changes_table({}, before, now, "Swedish"), "")

    def test_what_does_not_fit_is_counted(self):
        names = [f"N{number}" for number in range(1000)]
        table = intake_changes.changes_table({}, dict.fromkeys(names, "x"), dict.fromkeys(names, "\u202e" * 200), "Swedish")
        rows = table.count("<tr><td>")
        self.assertGreater(rows, 0)
        self.assertLess(len(table), 50_000)
        self.assertIn(f"**{1000 - rows:,} more did not fit here.**", table)
        self.assertIn("3,500 more characters", self.table("x", "y" * 5000))
        self.assertNotIn("<table>", self.table("\u202d" * 5000, "\u202e" * 5000))

    def test_every_text_of_the_repository_is_found(self):
        for path in (REPOSITORY / "translations").glob("*/*/strings.xml"):
            parsed = intake_changes.english_texts(path)
            self.assertEqual(intake_changes.texts_of(path.read_bytes()), parsed, path)


class Answer(io.BytesIO):
    """What an opener returns."""


class Opener:
    def __init__(self, content=b"", error=None):
        self.content = content
        self.error = error
        self.asked = []

    def open(self, request, timeout):
        self.asked.append(request.full_url)
        if self.error:
            raise self.error
        return Answer(self.content)


class Folders(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)

    def write(self, name, content):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
        return path

    def event(self, body, number=12):
        event = {
            "issue": {"number": number, "body": body, "user": {"login": "someone"}},
            "repository": {"default_branch": "master"},
        }
        return str(self.write("event.json", json.dumps(event).encode()))


class Read(Folders):
    issue_on_github = None

    def read(self, body, opener=None):
        self.write("translations/0.7/EN-US.xml", xml_of(ENGLISH))
        output = self.root / "artifact"
        shutil.rmtree(output, ignore_errors=True)
        arguments = ["--event", self.event(body), "--tool", TOOL, "--output", str(output)]
        arguments += ["--translations", str(self.root / "translations"), "--repository", "owner/name"]
        github = self.issue_on_github or Github(body)
        intake_read.main(arguments, opener or Opener(error=AssertionError("no download")), github)
        report = json.loads((output / "report.json").read_text(encoding="utf-8"))
        files = sorted(path.name for path in output.glob("files/*"))
        return report, files

    def assert_refused(self, result, *words):
        report, files = result
        self.assertFalse(report["ok"], report)
        self.assertEqual(files, [])
        said = " ".join(message["message"] for message in report["messages"])
        for word in words:
            self.assertIn(word, said)
        return said

    def test_a_good_translation_gives_three_files(self):
        report, files = self.read(body_of(shared()))
        self.assertTrue(report["ok"], report)
        self.assertEqual(report["status"], "new")
        self.assertEqual(files, ["details.json", "flag.png", "strings.xml"])

    def test_the_oldest_versions_need_no_flag(self):
        self.write("translations/0.2/EN-US.xml", xml_of(english_of("0.2")))
        for flag in (b"", b"<html>not a picture</html>"):
            with self.subTest(flag=flag):
                report, files = self.read(body_of(shared(version="0.2", flag=flag)))
                self.assertTrue(report["ok"], report)
                self.assertEqual(files, ["details.json", "strings.xml"])

    def test_a_cut_off_text_is_refused(self):
        block = shared()
        self.assert_refused(self.read(body_of(block[: len(block) // 2])), "cut off")

    def test_two_blocks_are_refused(self):
        self.assert_refused(self.read(body_of(shared() + shared())), "more than one")

    def test_a_hostile_folder_name_is_refused(self):
        for folder in ("..", "../../x", ".github", "a/b", "CON", "@name`"):
            with self.subTest(folder=folder):
                said = self.assert_refused(self.read(body_of(shared(folder=folder))), "folder")
                self.assertNotIn("`", said)

    def test_names_with_signs_are_cleaned_and_refused_or_kept_as_words(self):
        report, files = self.read(body_of(shared(translator="@name`\n", language="`@all`\u00e5")))
        self.assertFalse(report["ok"], report)
        self.assertEqual(files, [])
        for value in [report["translator"], report["language"]] + [m["message"] for m in report["messages"]]:
            self.assertNotIn("`", value)
            self.assertNotIn("\n", value)

    def test_a_huge_body_is_refused(self):
        self.assert_refused(self.read("x" * (2 * 1024 * 1024)), "too large")

    def test_a_body_without_a_translation_says_so(self):
        for body in ("", None, "hello"):
            with self.subTest(body=body):
                self.assert_refused(self.read(body), "no translation")

    def test_a_dropped_file_is_downloaded(self):
        opener = Opener(shared().encode())
        report, _ = self.read(f"file\n\n[translation.txt]({FILE_URL})", opener)
        self.assertTrue(report["ok"], report)
        self.assertEqual(opener.asked, [FILE_URL])

    def test_a_text_and_a_file_together_are_refused(self):
        self.assert_refused(self.read(body_of(shared()) + FILE_URL), "remove one")

    def test_the_issue_is_read_as_it_is_now(self):
        self.issue_on_github = Github(body_of(shared(translator="Newer")))
        report, _ = self.read(body_of(shared(translator="Older")))
        self.assertEqual(report["translator"], "Newer")

    def test_a_closed_or_unlabelled_issue_is_left(self):
        for change in ({"state": "closed"}, {"labels": []}):
            with self.subTest(change=change):
                self.issue_on_github = Github(body_of(shared()))
                self.issue_on_github.issue.update(change)
                report, files = self.read("")
                self.assertEqual((report.get("skip"), files), (True, []))

    def test_only_github_attachments_are_downloaded(self):
        for url in (
            "https://example.org/user-attachments/files/1/a.txt",
            "http://github.com/user-attachments/files/1/a.txt",
            "https://github.com.example.org/user-attachments/files/1/a.txt",
            "https://github.com/someone/repo/files/1/a.txt",
        ):
            with self.subTest(url=url):
                self.assert_refused(self.read(f"[a.txt]({url})"), "no translation")

    def test_two_files_are_refused(self):
        other = FILE_URL.replace("/1/", "/2/")
        self.assert_refused(self.read(f"{FILE_URL}\n{other}"), "one file")

    def test_a_large_file_is_refused(self):
        opener = Opener(b"x" * (256 * 1024 + 1))
        self.assert_refused(self.read(FILE_URL, opener), "256 KB")

    def test_a_failed_download_is_reported(self):
        opener = Opener(error=urllib.error.URLError("unreachable"))
        self.assert_refused(self.read(FILE_URL, opener), "could not be downloaded")

    def test_redirects_stay_with_github(self):
        handler = intake_read.GithubRedirects()
        request = urllib.request.Request(FILE_URL)
        allowed = "https://objects.githubusercontent.com/a?token=b"
        self.assertIsNotNone(handler.redirect_request(request, None, 302, "Found", {}, allowed))
        for target in (
            "https://example.org/a",
            "http://objects.githubusercontent.com/a",
            "https://githubusercontent.com.example.org/a",
            "https://evilgithubusercontent.com/a",
        ):
            with self.subTest(target=target), self.assertRaises(urllib.error.URLError):
                handler.redirect_request(request, None, 302, "Found", {}, target)


class Github:
    """Remembers what would have been done on GitHub."""

    def __init__(self, body=""):
        self.comments = []
        self.pulls = []
        self.issue = {"number": 12, "body": body, "state": "open", "labels": [{"name": "translation"}], "user": {"login": "someone"}}

    def get_issue(self, number):
        return json.loads(json.dumps(self.issue))

    def on(self, number):
        return [comment["body"] for comment in self.list_comments(number)]

    def list_comments(self, number):
        return [comment for comment in self.comments if comment["number"] == number]

    def create_comment(self, number, body):
        comment = {"id": len(self.comments) + 1, "number": number, "body": body, "user": {"login": BOT}}
        self.comments.append(comment)

    def update_comment(self, comment_id, body):
        next(c for c in self.comments if c["id"] == comment_id)["body"] = body

    def find_pull(self, branch):
        return next((pull for pull in self.pulls if pull["head"] == branch), None)

    def create_pull(self, branch, base, title, body):
        pull = {"number": 100 + len(self.pulls), "head": branch, "base": base, "title": title, "body": body}
        self.pulls.append(pull)
        return pull

    def update_pull(self, number, title, body):
        next(p for p in self.pulls if p["number"] == number).update(title=title, body=body)


def git(folder, *arguments):
    return subprocess.run(
        ["git", "-C", str(folder), *arguments], check=True, capture_output=True, text=True
    ).stdout.strip()


class Publish(Folders):
    def setUp(self):
        super().setUp()
        self.origin = self.root / "origin.git"
        self.checkout = self.root / "checkout"
        subprocess.run(["git", "init", "--bare", "-q", "-b", "master", str(self.origin)], check=True)
        subprocess.run(["git", "clone", "-q", str(self.origin), str(self.checkout)], check=True, capture_output=True)
        git(self.checkout, "config", "core.autocrlf", "false")
        self.write("checkout/translations/0.7/EN-US.xml", xml_of(ENGLISH))
        self.commit("start")
        git(self.checkout, "push", "-q", "origin", "HEAD:master")
        self.github = Github()

    def commit(self, message):
        git(self.checkout, "add", "-A")
        git(self.checkout, "-c", "user.name=A Person", "-c", "user.email=person@example.org", "commit", "-qm", message)

    def artifact(self, translation=None, details=None, flag=PNG, **changes):
        shutil.rmtree(self.root / "artifact", ignore_errors=True)
        report = {
            "ok": True,
            "folder": "sv-SE_Sopor",
            "version": "0.7",
            "language": "Swedish",
            "translator": "Sopor",
            "status": "new",
            "publishedTranslator": None,
            "changedDetails": [],
            "bodySha256": hashlib.sha256(self.github.issue["body"].encode()).hexdigest(),
            "counts": {"texts": 1, "translated": 1, "percent": 100, "changed": None, "errors": 0, "warnings": 0},
            "messages": [],
            "moreMessages": 0,
        } | changes
        self.write("artifact/report.json", json.dumps(report).encode())
        if report["ok"] is True:
            self.write("artifact/files/strings.xml", translation or strings_of())
            self.write("artifact/files/details.json", details_of(**(details or {})))
            if flag is not None:
                self.write("artifact/files/flag.png", flag)

    def publish(self, *extra):
        git(self.checkout, "checkout", "-q", "master")
        arguments = ["--event", self.event("an older text"), "--artifact", str(self.root / "artifact")]
        arguments += ["--checkout", str(self.checkout), "--repository", "owner/name", *extra]
        return intake_publish.main(arguments, self.github)

    def branch_files(self):
        return git(self.origin, "diff", "--name-only", "master", BRANCH).splitlines()

    def test_a_new_translation_gets_a_branch_a_request_and_a_comment(self):
        self.artifact()
        self.publish()
        folder = "translations/0.7/sv-SE_Sopor/"
        self.assertEqual(self.branch_files(), [folder + "details.json", folder + "flag.png", folder + "strings.xml"])
        [pull] = self.github.pulls
        self.assertEqual((pull["head"], pull["base"]), (BRANCH, "master"))
        for words in ("Closes #12", "by [someone](https://github.com/someone)", "`Sopor`", "new translation", "1 of 1 translated (100%)", "Approve workflows", "after each edit"):
            self.assertIn(words, pull["body"])
        [comment] = self.github.on(12)
        self.assertIn("#100", comment)
        self.assertIn("new issue", comment)
        self.assertEqual(self.github.on(100), [])

    def test_each_edit_is_a_new_commit_with_a_comment_on_the_request(self):
        self.artifact(translation=strings_of(("A", "1"), ("B", "2")))
        self.publish()
        first = git(self.origin, "rev-parse", BRANCH)
        self.publish()
        self.assertEqual(git(self.origin, "rev-parse", BRANCH), first)
        self.assertEqual(self.github.on(100), [])
        self.artifact(translation=strings_of(("A", "one"), ("C", "3")))
        self.publish()
        self.assertEqual(git(self.origin, "rev-parse", f"{BRANCH}~1"), first)
        self.assertEqual((len(self.github.pulls), len(self.github.on(12))), (1, 1))
        [said] = self.github.on(100)
        for words in ("1 changed", "1 added", "1 removed", "A", "Approve workflows"):
            self.assertIn(words, said)

    def test_the_comment_on_the_request_names_the_details_that_changed(self):
        self.artifact()
        self.publish()
        self.artifact(details={"credit": "Somebody", "displayName": "x"}, flag=PNG + b"x")
        self.publish()
        [said] = self.github.on(100)
        for words in ("credit", "display name", "flag"):
            self.assertIn(words, said)

    def test_another_folder_replaces_the_earlier_one(self):
        self.artifact()
        self.publish()
        self.artifact(folder="sv-SE_Other")
        self.publish()
        self.assertTrue(all("sv-SE_Other" in name for name in self.branch_files()), self.branch_files())
        self.assertEqual(len(self.branch_files()), 3)
        self.assertIn("sv-SE_Other", self.github.on(100)[0])

    def test_a_change_by_hand_is_kept_in_the_history_and_pointed_out(self):
        self.artifact()
        self.publish()
        git(self.checkout, "checkout", "-q", BRANCH)
        self.write("checkout/translations/0.7/sv-SE_Sopor/strings.xml", b"by hand")
        self.commit("by hand")
        git(self.checkout, "push", "-q", "origin", BRANCH)
        by_hand = git(self.origin, "rev-parse", BRANCH)
        self.artifact(translation=strings_of(("A", "1")))
        self.publish()
        self.assertEqual(git(self.origin, "rev-parse", f"{BRANCH}~1"), by_hand)
        self.assertIn("by hand", self.github.on(100)[0])

    def test_the_request_says_who_opened_the_issue_and_what_is_not_verified(self):
        self.artifact(status="changed", changedDetails=["flag", "source"])
        self.publish()
        body = self.github.pulls[0]["body"]
        for words in ("same translator", "not verified", "opened by [someone](https://github.com/someone)", "flag", "link"):
            self.assertIn(words, body)

    def test_changed_texts_are_shown_next_to_the_english(self):
        details = ("details.json", details_of())
        self.publish_on_master(("strings.xml", strings_of(("Main.Open", "Oppna"), ("Main.Same", "x"))), details, ("flag.png", PNG))
        for now in ("Visa &lt;b&gt;\nrad", "Visa igen"):
            self.artifact(translation=strings_of(("Main.Open", now), ("Main.Same", "x")), status="changed")
            self.publish()
        body = self.github.pulls[0]["body"]
        self.assertIn("1 changed text\n", body)
        self.assertIn("you speak `Swedish`", body)
        self.assertIn(
            "<tr><td><code>Open</code><br><sub><code>Main&#x2e;Open</code></sub></td>"
            '<td dir="auto"><code>Oppna</code></td><td dir="auto"><code>Visa igen</code></td></tr>',
            body,
        )
        self.assertNotIn("Same", body)

    def test_a_first_upload_shows_no_table(self):
        self.artifact(translation=strings_of(("Main.Open", "Oppna")))
        self.publish()
        self.assertNotIn("<table>", self.github.pulls[0]["body"])

    def test_an_odd_account_name_makes_no_link(self):
        for login in ("a](http://x)", "a/b", "", "name[bot]"):
            self.assertNotIn("](", intake_publish.account(login).replace(login, ""))
            self.assertTrue(intake_publish.account(login).startswith("`"))

    def test_another_persons_translation_is_pointed_out(self):
        self.artifact(status="someoneElse", publishedTranslator="Nils")
        self.publish()
        self.assertIn("`Nils`", self.github.pulls[0]["body"])
        self.assertIn("not verified", self.github.pulls[0]["body"])

    def test_no_words_of_a_stranger_can_close_another_issue(self):
        words = "fixes #5 closes GH-6 fix a/b#7 https://github.com/a/b/issues/8"
        self.artifact(translator=words, language="fixes GH-9", messages=[{"severity": "warning", "message": words}])
        self.publish()
        self.artifact(translation=strings_of((words, "x")), translator=words, language="fixes GH-9")
        self.publish()
        [pull] = self.github.pulls
        everything = "\n".join([pull["title"], pull["body"], *self.github.on(12), *self.github.on(100)])
        everything = everything.replace("Closes #12", "").replace("#100", "").replace("in #12", "")
        self.assertIsNone(re.search(r"(?i)#\d|gh-\d|/(issues|pull)/\d", everything), everything)

    def test_an_edit_with_errors_is_also_said_on_the_request(self):
        self.artifact()
        self.publish()
        before = git(self.origin, "rev-parse", BRANCH)
        self.artifact(ok=False, messages=[{"severity": "error", "message": "no"}])
        self.publish()
        self.publish()
        self.assertEqual(git(self.origin, "rev-parse", BRANCH), before)
        [said] = self.github.on(100)
        self.assertIn("earlier version", said)

    def test_a_closed_or_edited_issue_is_left_alone(self):
        for change in ({"state": "closed"}, {"body": "newer"}, {"labels": []}):
            with self.subTest(change=change):
                self.github = Github()
                self.artifact()
                self.github.issue.update(change)
                self.publish()
                self.assertEqual((self.github.pulls, self.github.comments), ([], []))
                self.assertEqual(git(self.origin, "branch", "--list", BRANCH), "")

    def test_problems_are_listed_and_nothing_is_pushed(self):
        self.artifact(ok=False, messages=[{"severity": "error", "message": "Fix @all ``` now"}], moreMessages=3)
        self.publish()
        [comment] = self.github.comments
        self.assertIn("```text\n- Fix @all ??? now\n", comment["body"])
        self.assertIn("3 more", comment["body"])
        self.assertEqual((self.github.pulls, git(self.origin, "branch", "--list", BRANCH)), ([], ""))

    def test_names_cannot_format_or_mention(self):
        self.artifact(translator="@all`\n#1", language="fixes #3 @name")
        self.publish()
        [pull] = self.github.pulls
        self.assertNotIn("@", pull["title"])
        self.assertNotIn("#", pull["title"])
        self.assertIn("`@all??# 1`", pull["body"])
        self.assertIn("`fixes # 3 @name`", pull["body"])

    def test_a_strangers_comment_is_not_taken_over(self):
        theirs = f"{intake_publish.MARKER}\nmine"
        self.github.comments.append({"id": 1, "number": 12, "body": theirs, "user": {"login": "someone"}})
        self.artifact(ok=False)
        self.publish()
        self.assertEqual(self.github.comments[0]["body"], theirs)
        self.assertEqual(len(self.github.comments), 2)

    def test_letters_and_spaces_of_other_languages_are_kept(self):
        kept = "a\u00a0b\u3000c\u200cd\u200de"
        self.assertEqual(intake_common.cleaned(kept, 100), kept)
        removed = "\x00\n\x7f\u0085\u2028\u2029\u202e\u2066\u200f\u061c`"
        self.assertEqual(intake_common.cleaned(removed, 100), "?" * len(removed))

    def publish_on_master(self, *files):
        for name, content in files:
            self.write(f"checkout/translations/0.7/sv-SE_Sopor/{name}", content)
        self.commit("published")
        git(self.checkout, "push", "-q", "origin", "HEAD:master")

    def test_a_translation_that_is_already_published_makes_no_request(self):
        self.publish_on_master(("strings.xml", strings_of()), ("details.json", details_of()), ("flag.png", PNG))
        self.artifact(status="changed")
        self.publish()
        self.assertEqual(self.github.pulls, [])
        self.assertIn("same as", self.github.on(12)[0])

    def test_going_back_to_the_published_one_is_said_on_the_request(self):
        self.publish_on_master(("strings.xml", strings_of()), ("details.json", details_of()), ("flag.png", PNG))
        self.artifact(translation=strings_of(("A", "1")), status="changed")
        self.publish()
        before = git(self.origin, "rev-parse", BRANCH)
        self.artifact(status="changed")
        self.publish()
        self.assertEqual(git(self.origin, "rev-parse", BRANCH), before)
        self.assertIn("earlier version", self.github.on(100)[0])

    def test_a_translation_without_a_flag_is_taken_in(self):
        folder = "translations/0.7/sv-SE_Sopor/"
        self.artifact()
        self.publish()
        self.artifact(flag=None)
        self.publish()
        self.assertEqual(self.branch_files(), [folder + "details.json", folder + "strings.xml"])
        self.assertIn("flag", self.github.on(100)[0])

    def test_a_bad_artifact_is_refused(self):
        def extra_file():
            self.write("artifact/files/more.txt", b"x")

        def missing_file():
            (self.root / "artifact/files/details.json").unlink()

        def beside():
            self.write("artifact/run.sh", b"x")

        def large():
            self.write("artifact/files/flag.png", b"x" * (64 * 1024 + 1))

        changes = [extra_file, missing_file, beside, large]
        reports = [{"folder": "../x"}, {"folder": ".git"}, {"folder": "a/b"}, {"version": ".."}]
        reports += [{"folder": "EN-US.xml"}, {"ok": "yes"}, {"counts": {}}, {"status": "other"}]
        for case in changes + reports:
            with self.subTest(case=getattr(case, "__name__", case)):
                if callable(case):
                    self.artifact()
                    case()
                else:
                    self.artifact(**case)
                with self.assertRaises(intake_publish.BadArtifact):
                    self.publish()
        self.assertEqual((self.github.pulls, git(self.origin, "branch", "--list", BRANCH)), ([], ""))

    def test_a_folder_in_other_letter_case_is_refused(self):
        self.write("checkout/translations/0.7/SV-SE_SOPOR/details.json", b"{}")
        self.commit("other case")
        self.artifact()
        with self.assertRaises(intake_publish.BadArtifact):
            self.publish()

    def test_what_reading_leaves_is_what_publishing_takes(self):
        shutil.rmtree(self.root / "artifact", ignore_errors=True)
        arguments = ["--event", self.event(body_of(shared())), "--tool", TOOL]
        arguments += ["--translations", str(self.checkout / "translations"), "--output", str(self.root / "artifact")]
        self.github.issue["body"] = body_of(shared())
        arguments += ["--repository", "owner/name"]
        intake_read.main(arguments, Opener(), self.github)
        # The reading job's checkout is thrown away, the publishing job has its own.
        git(self.checkout, "clean", "-qfd")
        self.publish()
        self.assertEqual(len(self.branch_files()), 3)
        self.assertEqual(len(self.github.pulls), 1)

    def test_a_failed_run_is_also_said_on_the_request(self):
        self.artifact()
        self.publish()
        self.publish("--failed")
        self.assertIn("later run", self.github.on(100)[0])

    def test_a_failed_run_says_so_on_the_issue(self):
        self.publish("--failed")
        self.assertIn("maintainer", self.github.comments[0]["body"])


if __name__ == "__main__":
    unittest.main()
