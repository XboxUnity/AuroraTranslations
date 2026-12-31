"""Reads the translation in an issue and leaves what was found in a folder.

    python .github/scripts/intake_read.py --event event.json --tool aurora-lang --output folder

The issue comes from a stranger, and the job that runs this can change nothing. The folder
gets report.json, and files/ with the translation when it has no errors.
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from intake_common import FILE_LIMITS, FILES_FOLDER, KIB, OPTIONAL_FILES, REPORT_FILE, body_hash, is_open_translation
from intake_github import Github

# As the tool looks for it: spaces, line breaks and quote marks do not matter.
MARKER = "-----BEGINAURORATRANSLATION"
LAYOUT = re.compile(r"[\s>]")
ATTACHMENT = re.compile(r"(?<![\w/])https://github\.com/user-attachments/files/[0-9]+/[A-Za-z0-9._~%-]+")
ATTACHMENT_ENDING = ".txt"
FILE_HOSTS = "github.com"
FILE_HOST_ENDING = ".githubusercontent.com"
MAX_BODY_BYTES = 1024 * KIB
MAX_FILE_BYTES = 256 * KIB
DOWNLOAD_SECONDS = 30
TOOL_SECONDS = 120
# The tool's exit codes that come with a report.
REPORTED_EXIT_CODES = (0, 1)
USER_AGENT = "aurora-translation-intake"
# The tool works on a stranger's text and needs nothing from GitHub.
TOKEN_VARIABLES = ("GH_TOKEN", "GITHUB_TOKEN")


class Refused(Exception):
    """The issue cannot be taken in, for a reason the translator is told."""


class GithubRedirects(urllib.request.HTTPRedirectHandler):
    """Follows a redirect only to GitHub's own hosts."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urllib.parse.urlsplit(newurl)
        host = target.netloc.lower()
        is_github = host == FILE_HOSTS or host.endswith(FILE_HOST_ENDING)
        if target.scheme != "https" or not is_github or "@" in host:
            raise urllib.error.URLError(f"redirected away from GitHub, to {host!r}")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def download(url, opener):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with opener.open(request, timeout=DOWNLOAD_SECONDS) as answer:
            data = answer.read(MAX_FILE_BYTES + 1)
    except OSError as error:
        print(f"The download failed: {error}", file=sys.stderr)
        raise Refused(
            "The attached file could not be downloaded, so attach it again and save the issue."
        ) from error
    if len(data) > MAX_FILE_BYTES:
        raise Refused(f"The attached file is larger than {MAX_FILE_BYTES // KIB} KB, so it is not a translation.")
    return data


def shared_text(body, opener):
    """The text to read: the issue's own, or that of the file attached to it."""
    data = body.encode("utf-8", errors="replace")
    if len(data) > MAX_BODY_BYTES:
        raise Refused("The issue is far too large to be a translation.")
    links = {link for link in ATTACHMENT.findall(body) if link.lower().endswith(ATTACHMENT_ENDING)}
    if MARKER in LAYOUT.sub("", body):
        if links:
            raise Refused(
                "The issue has both a pasted translation and an attached file, so remove one of them."
            )
        return data
    if len(links) > 1:
        raise Refused("Attach only one file with a translation.")
    if not links:
        # The tool says that there is no translation here.
        return data
    return download(links.pop(), opener)


def receive(tool, translations, data, output):
    """Runs the tool on the text and copies its report and the translation to `output`."""
    with tempfile.TemporaryDirectory() as work:
        input_file = Path(work, "input.txt")
        input_file.write_bytes(data)
        report_file = output / REPORT_FILE
        command = [tool, "receive", "--input", str(input_file), "--report", str(report_file)]
        command += ["--translations", str(translations)]
        environment = {name: value for name, value in os.environ.items() if name not in TOKEN_VARIABLES}
        result = subprocess.run(command, timeout=TOOL_SECONDS, check=False, env=environment)
    if result.returncode not in REPORTED_EXIT_CODES:
        sys.exit(f"aurora-lang receive failed with exit code {result.returncode}")
    report = json.loads(report_file.read_text(encoding="utf-8"))
    if report["ok"]:
        # The tool only writes a translation whose folder and version names are safe.
        folder = translations / report["version"] / report["folder"]
        (output / FILES_FOLDER).mkdir()
        for name in FILE_LIMITS:
            if name in OPTIONAL_FILES and not (folder / name).exists():
                continue
            shutil.copyfile(folder / name, output / FILES_FOLDER / name)


def write_report(output, changes):
    """Adds to the report in `output`, which need not exist yet."""
    path = output / REPORT_FILE
    report = {}
    if path.exists():
        report = json.loads(path.read_text(encoding="utf-8"))
    path.write_text(json.dumps(report | changes), encoding="utf-8")


def main(arguments=None, opener=None, github=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--event", required=True, type=Path)
    parser.add_argument("--tool", required=True)
    parser.add_argument("--translations", default=Path("translations"), type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--repository", default=os.environ.get("GITHUB_REPOSITORY"))
    options = parser.parse_args(arguments)

    print("Step 1/2: taking the text from the issue", flush=True)
    event = json.loads(options.event.read_text(encoding="utf-8"))
    options.output.mkdir(parents=True)
    # As it is now, not as the event had it, so that running an old run brings nothing back.
    issue = (github or Github(options.repository)).get_issue(int(event["issue"]["number"]))
    if not is_open_translation(issue):
        write_report(options.output, {"skip": True})
        print("The issue is closed or no longer a translation, so nothing is done", flush=True)
        return
    read = {"bodySha256": body_hash(issue)}
    try:
        data = shared_text(issue.get("body") or "", opener or urllib.request.build_opener(GithubRedirects))
    except Refused as refusal:
        messages = [{"severity": "error", "message": str(refusal)}]
        write_report(options.output, read | {"ok": False, "messages": messages, "moreMessages": 0})
        print("The issue cannot be taken in", flush=True)
        return
    print("Step 2/2: reading and checking the translation", flush=True)
    receive(options.tool, options.translations, data, options.output)
    write_report(options.output, read)


if __name__ == "__main__":
    main()
