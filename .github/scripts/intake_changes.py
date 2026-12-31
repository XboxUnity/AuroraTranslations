"""Shows how a shared translation differs from the published one, for someone who speaks the
language. The texts come from strangers, so nothing in them may act on GitHub."""

import html
import re
import unicodedata
import xml.etree.ElementTree as ElementTree

from intake_common import REMOVED

# How xml::write lays out one text.
TEXT_START = b'<data name="'
NAME_END = b'"><value>'
TEXT_END = b"</value></data>"
# GitHub takes 65,536 characters for a pull request, which has other parts too.
MAX_ROWS_LENGTH = 45_000
MAX_TEXT_CHARACTERS = 1_500
SIGN = re.compile(r"[!-/:-@\[-`{-~]")


def texts_of(strings):
    """The texts of a strings.xml by name, taken apart as text and not as XML."""
    texts = {}
    for chunk in strings.replace(b"\r\n", b"\n").split(TEXT_START)[1:]:
        name, _, rest = chunk.partition(NAME_END)
        text = rest.partition(TEXT_END)[0]
        texts[plain(name)] = plain(text)
    return texts


def plain(data):
    return html.unescape(data.decode("utf-8", errors="replace")).replace("\r\n", "\n").replace("\r", "\n")


def english_texts(path):
    """The texts of Aurora's own English file, which is the repository's and not a stranger's."""
    texts = {}
    for data in ElementTree.parse(path).getroot().iter("data"):
        texts[data.get("name")] = (data.findtext("value") or "").replace("\r\n", "\n")
    return texts


def shown_character(character):
    if character == "\n":
        return character
    # What cannot be seen could hide a change, so it is named.
    is_hidden = character in REMOVED and character != "`"
    if is_hidden or unicodedata.category(character) == "Cc":
        return f"[U+{ord(character):04X}]"
    return character


def harmless(text):
    """As HTML that shows the text as it is. Every sign is written as a code, so that GitHub
    finds no link, mention, reference or formatting in it."""
    seen = "".join(shown_character(character) for character in text)
    return SIGN.sub(lambda sign: f"&#x{ord(sign[0]):x};", seen).replace("\n", "<br>")


def cell(text):
    if text is None:
        return "<em>none</em>"
    if text == "":
        return "<em>empty</em>"
    if text.isspace():
        return "<em>only spaces or line breaks</em>"
    more = ""
    if len(text) > MAX_TEXT_CHARACTERS:
        more = f" <em>and {len(text) - MAX_TEXT_CHARACTERS:,} more characters</em>"
    return f"<code>{harmless(text[:MAX_TEXT_CHARACTERS])}</code>{more}"


def row(name, english, before, now):
    # Each text gets the direction of its own language.
    return (
        f"<tr><td>{cell(english)}<br><sub>{cell(name)}</sub></td>"
        f'<td dir="auto">{cell(before)}</td><td dir="auto">{cell(now)}</td></tr>\n'
    )


def changes_table(english, published, shared, language):
    """The texts that differ, next to the English. `language` is shown as it is."""
    names = list(dict.fromkeys([*english, *shared, *published]))
    changed = [name for name in names if published.get(name) != shared.get(name)]
    if not changed:
        return ""
    rows = []
    length = 0
    for name in changed:
        one = row(name, english.get(name), published.get(name), shared.get(name))
        if length + len(one) <= MAX_ROWS_LENGTH:
            rows.append(one)
            length += len(one)
    noun = "texts"
    if len(changed) == 1:
        noun = "text"
    text = f"### {len(changed):,} changed {noun}\n\nPlease compare with the English if you speak {language}.\n\n"
    if rows:
        head = '<tr><th width="34%">English</th><th width="33%">Before</th><th width="33%">Now</th></tr>\n'
        text += f"<table>\n{head}{''.join(rows)}</table>\n\n"
    left_out = len(changed) - len(rows)
    if left_out:
        text += f'**{left_out:,} more did not fit here.** They are under "Files changed".\n\n'
    return text
