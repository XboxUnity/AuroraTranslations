"""Turns what intake_read.py found into a branch, a pull request and a comment on the issue.

    python .github/scripts/intake_publish.py --event event.json --artifact folder

The job that runs this may write to the repository. It runs nothing from the artifact, and
trusts nothing in it: the files are checked again and only copied, and every word of a
stranger is cleaned before it is shown.
"""

import argparse
import json
import os
import re
import stat
import subprocess
import sys
import tempfile
from pathlib import Path

from intake_changes import changes_table, english_texts, texts_of
from intake_common import (
    FILE_LIMITS,
    FILES_FOLDER,
    KIB,
    OPTIONAL_FILES,
    REPORT_FILE,
    body_hash,
    cleaned,
    is_open_translation,
)
from intake_github import Github

MARKER = "<!-- aurora-translation-intake -->"
BOT_LOGIN = "github-actions[bot]"
BOT_EMAIL = "41898282+github-actions[bot]@users.noreply.github.com"
BRANCH = "translation/issue-{number}"
TRANSLATIONS = "translations"
ENGLISH_FILE = "EN-US.xml"
MAX_REPORT_BYTES = 256 * KIB
MAX_MESSAGES = 30
MAX_MESSAGE_CHARACTERS = 400
MAX_NAME_CHARACTERS = 100
MAX_TITLE_NAME_CHARACTERS = 40
# As `check_folder` in the tool has it.
MAX_FOLDER_LENGTH = 38
FOLDER_NAME = re.compile(r"[A-Za-z0-9_-][A-Za-z0-9_.-]*")
DEVICE_NAMES = {"CON", "PRN", "AUX", "NUL"} | {f"{kind}{n}" for kind in ("COM", "LPT") for n in range(1, 10)}
# As `is_version` in the tool has it (tool/core/src/version_format.rs).
MAX_VERSION_LENGTH = 42
VERSION_NAME = re.compile(r"[0-9]+\.[0-9]+")
# What a link can hold as it is, which is what GitHub allows in the name of an account.
LOGIN = re.compile(r"[A-Za-z0-9_-]+")
STATUSES = ("new", "changed", "someoneElse")
COUNTS = ("texts", "translated", "percent", "errors", "warnings")
# The fields of details.json and the flag, by the names the report and the comments use.
DETAIL_NAMES = {
    "flag": "flag picture",
    "language": "language",
    "displayName": "display name",
    "code": "language code",
    "translator": "translator",
    "credit": "credit",
    "source": "link",
    "sameAsEnglish": "texts marked as the same as English",
}
# What GitHub would take for a reference to an issue, which a closing word acts on.
REFERENCES = (
    (re.compile(r"#(?=[0-9])"), "# "),
    (re.compile(r"(?i)(gh)-(?=[0-9])"), r"\1 - "),
    (re.compile(r"(?i)/(issues|pull)/(?=[0-9])"), r"/\1/ "),
)
MAX_LISTED_TEXTS = 10
APPROVE = 'select "Approve workflows to run"'


class BadArtifact(Exception):
    """The artifact is not what the reading job makes, so nothing is done with it."""


def require(condition, what):
    if not condition:
        raise BadArtifact(what)


def read_file(path, limit):
    """The content of a plain file, not followed through a link."""
    status = os.lstat(path)
    require(stat.S_ISREG(status.st_mode), f"{path.name} is not a plain file")
    require(status.st_size <= limit, f"{path.name} is too large")
    return path.read_bytes()


def is_count(value):
    return type(value) is int and value >= 0


def is_version(text):
    return len(text) <= MAX_VERSION_LENGTH and VERSION_NAME.fullmatch(text) is not None


def is_skip(report):
    return isinstance(report, dict) and report.get("skip") is True


def check_report(report):
    if is_skip(report):
        return
    require(isinstance(report, dict) and type(report.get("ok")) is bool, "the report has no result")
    messages = report.get("messages")
    require(isinstance(messages, list) and is_count(report.get("moreMessages")), "the report has no messages")
    require(
        all(isinstance(m, dict) and isinstance(m.get("message"), str) for m in messages),
        "a message is not a text",
    )
    require(isinstance(report.get("bodySha256"), str), "the report does not say what was read")
    if not report["ok"]:
        return
    changed = report.get("changedDetails")
    require(
        isinstance(changed, list) and all(isinstance(c, str) and c in DETAIL_NAMES for c in changed),
        "the changed details are not known",
    )
    folder = report.get("folder")
    require(
        isinstance(folder, str)
        and FOLDER_NAME.fullmatch(folder) is not None
        and len(folder) <= MAX_FOLDER_LENGTH
        and not folder.endswith(".")
        and not folder.lower().endswith(".xml")
        and folder.split(".")[0].upper() not in DEVICE_NAMES,
        "the folder name is not safe",
    )
    version = report.get("version")
    require(isinstance(version, str) and is_version(version), "the version is not safe")
    require(all(isinstance(report.get(key), str) for key in ("language", "translator")), "a name is not a text")
    require(report.get("status") in STATUSES, "the status is not known")
    require(isinstance(report.get("publishedTranslator"), (str, type(None))), "a name is not a text")
    counts = report.get("counts")
    require(
        isinstance(counts, dict)
        and all(is_count(counts.get(key)) for key in COUNTS)
        and (counts.get("changed") is None or is_count(counts["changed"])),
        "the counts are not numbers",
    )


def load_artifact(artifact):
    """The report, and the translation's files when it has no errors."""
    names = sorted(os.listdir(artifact))
    require(REPORT_FILE in names, "there is no report")
    try:
        report = json.loads(read_file(artifact / REPORT_FILE, MAX_REPORT_BYTES).decode("utf-8"))
    except (ValueError, RecursionError) as error:
        raise BadArtifact(f"the report cannot be read ({error})") from error
    check_report(report)
    has_files = not is_skip(report) and report["ok"]
    expected = [REPORT_FILE]
    if has_files:
        expected.append(FILES_FOLDER)
    require(names == sorted(expected), "the artifact holds other files than expected")
    files = {}
    if has_files:
        folder = artifact / FILES_FOLDER
        require(stat.S_ISDIR(os.lstat(folder).st_mode), f"{FILES_FOLDER} is not a folder")
        given = set(os.listdir(folder))
        require(
            given <= set(FILE_LIMITS) and given | OPTIONAL_FILES == set(FILE_LIMITS),
            "the translation is not exactly its files",
        )
        files = {name: read_file(folder / name, limit) for name, limit in FILE_LIMITS.items() if name in given}
    return report, files


class Git:
    def __init__(self, folder):
        self.folder = folder

    def run(self, *arguments, accepted=(0,)):
        command = ["git", "-C", str(self.folder), *arguments]
        result = subprocess.run(command, capture_output=True, text=True, encoding="utf-8", check=False)
        if result.returncode not in accepted:
            sys.exit(f"git {arguments[0]} failed: {result.stderr.strip()}")
        return result

    def output(self, *arguments):
        return self.run(*arguments).stdout.strip()


def defused(text):
    """Without what GitHub reads as a reference to an issue."""
    for pattern, replacement in REFERENCES:
        text = pattern.sub(replacement, text)
    return text


def shown(text, limit):
    """A stranger's words as they may be repeated."""
    return defused(cleaned(text, limit))


def code(text):
    """Words of a stranger shown as they are: no formatting, mention or link."""
    return f"`{shown(text, MAX_NAME_CHARACTERS) or ' '}`"


def account(login):
    """Links to who opened the issue, so that a text can be traced to them. Unlike a mention,
    this sends them no notification."""
    if LOGIN.fullmatch(login) is None:
        return code(login)
    return f"[{login}](https://github.com/{login})"


def title_words(text):
    """For a title, which may become a commit message where "@" and "#" act."""
    return defused(re.sub(r"[^A-Za-z0-9 ._()'-]", "?", text[:MAX_TITLE_NAME_CHARACTERS]))


def code_block(lines):
    return "```text\n" + "".join(f"- {line}\n" for line in lines) + "```\n"


def message_block(report):
    messages = report["messages"]
    if not messages:
        return ""
    lines = [shown(m["message"], MAX_MESSAGE_CHARACTERS) for m in messages[:MAX_MESSAGES]]
    left_out = report["moreMessages"] + max(0, len(messages) - MAX_MESSAGES)
    more = f"\nThere are {left_out} more like these.\n" if left_out else ""
    return f"{code_block(lines)}{more}"


def status_line(report, login):
    if report["status"] == "new":
        return "This is a new translation."
    if report["status"] == "changed":
        return (
            "It names the same translator as the published one (not verified). "
            f"The issue was opened by {account(login)}."
        )
    other = code(report["publishedTranslator"] or "")
    return (
        f"**There is already a translation in this folder by {other}, and this one names a different "
        f"translator (not verified).** Check that {account(login)} may replace it before merging."
    )


def pull_text(report, number, login, changes):
    version, folder = report["version"], report["folder"]
    counts = report["counts"]
    title = (
        f"Translation: {title_words(report['language'])} for {version}"
        f" by {title_words(report['translator'])}"
    )
    texts = f"{counts['translated']:,} of {counts['texts']:,} translated ({counts['percent']}%)"
    if counts["changed"] is not None:
        texts += f", {counts['changed']} changed from the published translation"
    details = ""
    if report["changedDetails"]:
        names = ", ".join(DETAIL_NAMES[name] for name in report["changedDetails"])
        details = f"- **Also changed from the published translation:** {names}\n"
    body = (
        f"Shared in #{number} by {account(login)}. Closes #{number}\n\n"
        f"- Language: {code(report['language'])} for Aurora `{version}`\n"
        f"- Translator: {code(report['translator'])}\n"
        f"- Folder: `{defused(f'{TRANSLATIONS}/{version}/{folder}')}`\n"
        f"- Texts: {texts}\n"
        f"{details}"
        f"- Warnings: {counts['warnings']}\n\n"
        f"{status_line(report, login)}\n\n{changes}{message_block(report)}\n"
        "The check named `validate` does not start on its own for a pull request that a workflow "
        f"opened: {APPROVE} below (this needs write access), also after each edit of the issue.\n"
    )
    return title, body


def comment(github, number, text):
    """Adds the one comment of this workflow to the issue, or updates it."""
    body = f"{MARKER}\n{text}"
    for existing in github.list_comments(number):
        if existing["user"]["login"] == BOT_LOGIN and existing["body"].startswith(MARKER):
            github.update_comment(existing["id"], body)
            return
    github.create_comment(number, body)


def add_comment(github, number, text):
    """Adds a comment to the pull request, unless it would repeat the last one."""
    body = f"{MARKER}\n{text}"
    ours = [c["body"] for c in github.list_comments(number) if c["user"]["login"] == BOT_LOGIN]
    if ours[-1:] != [body]:
        github.create_comment(number, body)


def check_target(checkout, version, folder):
    """Refuses to write through a link, or beside a folder that differs only in letter case."""
    version_folder = checkout / TRANSLATIONS / version
    target = version_folder / folder
    for path in (checkout / TRANSLATIONS, version_folder, target, *(target / name for name in FILE_LIMITS)):
        require(not os.path.islink(path), f"{path.name} is a link")
    require((version_folder / ENGLISH_FILE).is_file(), f"there is no version {version}")
    others = [n for n in os.listdir(version_folder) if n.lower() == folder.lower() and n != folder]
    require(not others, "a folder differs only in letter case")


def read_translation(folder):
    """The files of a translation folder, or nothing for one that is not complete."""
    paths = [folder / name for name in FILE_LIMITS if name not in OPTIONAL_FILES or (folder / name).exists()]
    if not all(path.is_file() and not path.is_symlink() for path in paths):
        return {}
    return {path.name: path.read_bytes() for path in paths}


def changed_details(before, after):
    try:
        old, new = json.loads(before["details.json"]), json.loads(after["details.json"])
        names = [DETAIL_NAMES[key] for key in DETAIL_NAMES if old.get(key) != new.get(key)]
    except (ValueError, RecursionError, AttributeError) as error:
        print(f"The earlier details cannot be compared: {error}", file=sys.stderr)
        names = ["details that cannot be compared"]
    if before.get("flag.png") != after.get("flag.png"):
        names.insert(0, DETAIL_NAMES["flag"])
    return names


def summary(before, after, earlier_path, path):
    """What differs from the translation that was on the branch."""
    lines = []
    if earlier_path != path:
        lines.append(f"- The folder is now `{defused(path)}` instead of `{defused(earlier_path)}`.")
    if not before:
        return "\n".join(lines) + "\n"
    old, new = texts_of(before["strings.xml"]), texts_of(after["strings.xml"])
    changed = [name for name in new if name in old and old[name] != new[name]]
    added = [name for name in new if name not in old]
    removed = [name for name in old if name not in new]
    lines.append(f"- Texts: {len(changed)} changed, {len(added)} added, {len(removed)} removed.")
    details = changed_details(before, after)
    if details:
        lines.append(f"- Also changed: {', '.join(details)}.")
    text = "\n".join(lines) + "\n"
    names = changed + added + removed
    if names:
        listed = [shown(name, MAX_NAME_CHARACTERS) for name in names[:MAX_LISTED_TEXTS]]
        text += "\n" + code_block(listed)
    return text


def published_changes(checkout, report, files):
    """The changed texts of a translation that is already published."""
    version_folder = checkout / TRANSLATIONS / report["version"]
    check_target(checkout, report["version"], report["folder"])
    published = read_translation(version_folder / report["folder"])
    if not published:
        return ""
    return changes_table(
        english_texts(version_folder / ENGLISH_FILE),
        texts_of(published["strings.xml"]),
        texts_of(files["strings.xml"]),
        code(report["language"]),
    )


def commit_translation(git, number, report, files):
    """Adds the translation to the issue's branch in a new commit, never replacing one.

    Returns the outcome and, for a new commit on an earlier one, what changed. The outcome is
    "published" when the default branch already has these files, "unchanged" when the branch
    does, and "pushed" otherwise."""
    version, folder = report["version"], report["folder"]
    branch = BRANCH.format(number=number)
    path = f"{TRANSLATIONS}/{version}/{folder}"
    base = git.output("rev-parse", "HEAD")
    check_target(git.folder, version, folder)
    if read_translation(git.folder / path) == files:
        return "published", ""

    listed = git.output("ls-remote", "origin", f"refs/heads/{branch}")
    old = listed.split()[0] if listed else ""
    if old:
        git.run("fetch", "--quiet", "origin", f"refs/heads/{branch}")
        # A branch that was merged is only moved on from where the default branch is now.
        if git.run("merge-base", "--is-ancestor", old, base, accepted=(0, 1)).returncode == 0:
            old = ""
    git.run("checkout", "--quiet", "-B", branch, old or base)
    check_target(git.folder, version, folder)

    before, earlier_path, by_hand = {}, path, False
    if old:
        fork = git.output("merge-base", base, old)
        since = f"{base}..{old}"
        names = git.output(
            "log", "--no-merges", "--fixed-strings", f"--author={BOT_EMAIL}", "--format=", "--name-only",
            since, "--", TRANSLATIONS,
        )
        ours = list(dict.fromkeys("/".join(n.split("/")[:3]) for n in names.splitlines() if n.count("/") >= 3))
        earlier_path = next((p for p in ours if (git.folder / p).is_dir()), path)
        before = read_translation(git.folder / earlier_path)
        authors = git.output("log", "--no-merges", "--format=%ae%n%ce", since).split()
        by_hand = any(author != BOT_EMAIL for author in authors)
        # Another folder that an earlier version used goes back to what it was.
        for other in ours:
            if other != path and git.output("ls-files", "--", other):
                git.run("restore", f"--source={fork}", "--staged", "--worktree", "--", other)

    target = git.folder / path
    target.mkdir(parents=True, exist_ok=True)
    for name, content in files.items():
        (target / name).write_bytes(content)
    for name in OPTIONAL_FILES - files.keys():
        (target / name).unlink(missing_ok=True)
    git.run("add", "--", path)
    if git.run("diff", "--cached", "--quiet", accepted=(0, 1)).returncode == 0:
        return "unchanged", ""

    verb = "Update" if old else "Add"
    message = f"{verb} the {defused(f'{version}/{folder}')} translation from issue #{number}"
    identity = ("-c", "user.name=" + BOT_LOGIN, "-c", "user.email=" + BOT_EMAIL)
    git.run(*identity, "commit", "--quiet", "-m", message)
    # Without force, so this fails when someone else added to the branch in the meantime.
    git.run("push", "--quiet", "origin", f"HEAD:refs/heads/{branch}")
    if not old:
        return "pushed", ""
    commit = git.output("rev-parse", "--short", "HEAD")
    text = (
        f"The issue was edited, and commit {commit} has the new version. Since the one before:\n\n"
        f"{summary(before, files, earlier_path, path)}"
    )
    if by_hand:
        text += (
            "\nSomeone had changed this branch by hand. This commit replaces the translation's files, "
            "so check that nothing of that is lost.\n"
        )
    return "pushed", f"{text}\nBefore merging, {APPROVE} again."


def publish(github, git, event, artifact):
    number = event["issue"]["number"]
    print("Step 1/3: checking what was read", flush=True)
    report, files = load_artifact(artifact)
    if is_skip(report):
        print("There was nothing to take in", flush=True)
        return
    issue = github.get_issue(number)
    if not is_open_translation(issue) or body_hash(issue) != report["bodySha256"]:
        # An edit starts a run of its own.
        print("The issue was closed or changed since it was read, so nothing is done", flush=True)
        return
    branch = BRANCH.format(number=number)
    pull = github.find_pull(branch)
    if not report["ok"]:
        earlier = ""
        if pull:
            earlier = "\nThe open pull request still has the earlier version of this translation.\n"
            add_comment(
                github,
                pull["number"],
                "An edit of the issue has errors, so this pull request still holds the earlier version.",
            )
        comment(
            github,
            number,
            "This translation cannot be taken in yet. Fix what is listed below, share it again on the "
            f"translation page and edit this issue to replace the old text.\n\n{message_block(report)}{earlier}",
        )
        return

    print("Step 2/3: committing the translation", flush=True)
    # Before the branch is checked out, so that it is compared with what is published now.
    table = published_changes(git.folder, report, files)
    outcome, changes = commit_translation(git, number, report, files)
    if outcome == "published":
        still = ""
        if pull:
            still = f" The open pull request #{pull['number']} still has the earlier version."
            add_comment(
                github,
                pull["number"],
                "The issue now holds the same translation as the published one. This pull request still "
                "holds the earlier version.",
            )
        comment(github, number, f"This translation is the same as the published one, so there is nothing to add.{still}")
        return

    print("Step 3/3: opening or updating the pull request", flush=True)
    title, body = pull_text(report, number, issue["user"]["login"], table)
    if pull is None:
        pull = github.create_pull(branch, event["repository"]["default_branch"], title, body)
    else:
        github.update_pull(pull["number"], title, body)
        if changes:
            add_comment(github, pull["number"], changes)
    comment(
        github,
        number,
        f"Thank you! The translation is in pull request #{pull['number']}. A maintainer looks at it "
        "before it is published. To change it before it is merged, edit this issue with the new text. "
        f"After the merge, open a new issue instead.\n\n{message_block(report)}",
    )


def main(arguments=None, github=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--event", required=True, type=Path)
    parser.add_argument("--artifact", type=Path)
    parser.add_argument("--checkout", default=Path("."), type=Path)
    parser.add_argument("--repository", default=os.environ.get("GITHUB_REPOSITORY"))
    parser.add_argument("--failed", action="store_true", help="only say on the issue that the run failed")
    options = parser.parse_args(arguments)

    event = json.loads(options.event.read_text(encoding="utf-8"))
    number = event["issue"]["number"]
    require(type(number) is int and number > 0, "the event has no issue number")
    github = github or Github(options.repository)
    if options.failed:
        comment(
            github,
            number,
            "Something went wrong while taking in this translation. Your text is safe in this issue, "
            "and a maintainer has to look at it.",
        )
        pull = github.find_pull(BRANCH.format(number=number))
        if pull:
            add_comment(
                github,
                pull["number"],
                "A later run for the issue failed, so check that this pull request holds what the issue says.",
            )
        return
    publish(github, Git(options.checkout), event, options.artifact)


if __name__ == "__main__":
    main()
