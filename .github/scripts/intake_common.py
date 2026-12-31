"""What reading and publishing a shared translation have in common."""

import hashlib
import unicodedata

TEMPLATE_LABEL = "translation"
REPORT_FILE = "report.json"
FILES_FOLDER = "files"
KIB = 1024
# Aurora 0.1 and 0.2 show no flags, so a translation for them may have none.
OPTIONAL_FILES = {"flag.png"}
# The most each file of a translation can be.
FILE_LIMITS = {"strings.xml": 8 * KIB * KIB, "details.json": 512 * KIB, "flag.png": 64 * KIB}
HIDDEN_CHARACTER = "?"
# The line and paragraph separators, the bidirectional controls and the mark that ends code.
# Other spaces and joiners are ordinary writing in some languages, so they stay.
REMOVED = frozenset(
    "`\u2028\u2029\u061c\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069"
)


def cleaned(text, limit):
    """A stranger's words without what could break a line apart or end code, cut to `limit`."""
    return "".join(
        HIDDEN_CHARACTER if character in REMOVED or unicodedata.category(character) == "Cc" else character
        for character in text[:limit]
    )


def is_open_translation(issue):
    """Whether the issue, as the API gives it, is still one to take in."""
    return issue["state"] == "open" and any(label["name"] == TEMPLATE_LABEL for label in issue["labels"])


def body_hash(issue):
    """Tells whether the text of an issue is still the one that was read."""
    return hashlib.sha256((issue.get("body") or "").encode("utf-8", errors="surrogatepass")).hexdigest()
