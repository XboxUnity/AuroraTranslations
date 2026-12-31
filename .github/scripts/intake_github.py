"""What is read and done on GitHub, through `gh`."""

import json
import subprocess
import sys
import tempfile
from pathlib import Path


class Github:
    def __init__(self, repository):
        self.repository = repository

    def api(self, method, path, payload=None, extra=()):
        command = ["gh", "api", "--method", method, f"repos/{self.repository}/{path}", *extra]
        with tempfile.TemporaryDirectory() as work:
            if payload is not None:
                body = Path(work, "payload.json")
                body.write_text(json.dumps(payload), encoding="utf-8")
                command += ["--input", str(body)]
            result = subprocess.run(command, capture_output=True, text=True, encoding="utf-8", check=False)
        if result.returncode != 0:
            sys.exit(f"gh api {method} {path} failed: {result.stderr.strip()} {result.stdout.strip()}")
        return result.stdout

    def get_issue(self, number):
        return json.loads(self.api("GET", f"issues/{number}"))

    def list_comments(self, number):
        lines = self.api("GET", f"issues/{number}/comments?per_page=100", extra=("--paginate", "--jq", ".[] | @json"))
        return [json.loads(line) for line in lines.split("\n") if line]

    def create_comment(self, number, body):
        self.api("POST", f"issues/{number}/comments", {"body": body})

    def update_comment(self, comment_id, body):
        self.api("PATCH", f"issues/comments/{comment_id}", {"body": body})

    def find_pull(self, branch):
        owner = self.repository.split("/")[0]
        pulls = json.loads(self.api("GET", f"pulls?state=open&head={owner}:{branch}"))
        return next(iter(pulls), None)

    def create_pull(self, branch, base, title, body):
        payload = {"head": branch, "base": base, "title": title, "body": body}
        return json.loads(self.api("POST", "pulls", payload))

    def update_pull(self, number, title, body):
        self.api("PATCH", f"pulls/{number}", {"title": title, "body": body})
