"""Builds the site folder as it is published: the page, the packs and the lists.

    python .github/scripts/build_site.py --output dist/site

The page lies at the root. Next to it lies what `aurora-lang publish` writes. The
folder is checked after it is built, and nothing is deployed when the check fails.
"""

import argparse
import configparser
import json
import shutil
import subprocess
import sys
import time
from html.parser import HTMLParser
from pathlib import Path

BASE_URL = "https://xboxunity.github.io/AuroraTranslations/"
REPOSITORY = Path(__file__).resolve().parents[2]
PAGE_FILE = "index.html"
VERSIONS_LIST = "list.ini"
WEB_LIST = "translations.json"
ENGLISH_FILE = "EN-US.xml"
STEPS = 4


class References(HTMLParser):
    """The files next to the page that the page's HTML asks for."""

    def __init__(self):
        super().__init__()
        self.names = []

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name in ("src", "href") and value is not None and value.startswith("./"):
                self.names.append(value.removeprefix("./"))


def read_list(site, name, problems):
    """An INI list of the site, or None when it cannot be read."""
    lists = configparser.ConfigParser(interpolation=None)
    try:
        lists.read_string((site / name).read_text(encoding="utf-8"), source=name)
    except FileNotFoundError:
        problems.append(f"{name}: this list is missing")
        return None
    except (configparser.Error, UnicodeDecodeError) as error:
        problems.append(f"{name}: this list cannot be read ({error})")
        return None
    return lists


def listed_file(name, section, base, problems):
    """The path in the site of the address a list section gives, or None."""
    url = section.get("url", "")
    if not url.startswith(base):
        problems.append(f"{name}: [{section.name}] has the address \"{url}\", which is not below {base}")
        return None
    return url.removeprefix(base)


def require_file(site, name, named_by, problems):
    if not (site / name).is_file():
        problems.append(f"{name}: this file is missing, {named_by} needs it")


def check_page(site, public_files, problems):
    try:
        page = (site / PAGE_FILE).read_text(encoding="utf-8")
    except FileNotFoundError:
        problems.append(f"{PAGE_FILE}: the page is missing")
    else:
        references = References()
        references.feed(page)
        for name in references.names:
            require_file(site, name, PAGE_FILE, problems)
    if not any(site.glob("assets/*.wasm")):
        problems.append("assets: the page's .wasm file is missing")
    for name in public_files:
        require_file(site, name, "the page", problems)


def check_packs(site, base, problems):
    versions = read_list(site, VERSIONS_LIST, problems)
    if versions is None:
        return
    if not versions.sections():
        problems.append(f"{VERSIONS_LIST}: no version is listed")
    for version in versions.sections():
        name = listed_file(VERSIONS_LIST, versions[version], base, problems)
        if name is None:
            continue
        packs = read_list(site, name, problems)
        if packs is None:
            continue
        if not packs.sections():
            problems.append(f"{name}: no pack is listed")
        for folder in packs.sections():
            pack = listed_file(name, packs[folder], base, problems)
            if pack is not None:
                require_file(site, pack, name, problems)


def check_web_list(site, problems):
    try:
        entries = json.loads((site / WEB_LIST).read_text(encoding="utf-8"))["translations"]
        if not isinstance(entries, list) or not entries:
            problems.append(f"{WEB_LIST}: \"translations\" must be a list with at least one translation")
            return
        for entry in entries:
            require_file(site, f"{entry['version']}/{entry['file']}", WEB_LIST, problems)
    except FileNotFoundError:
        problems.append(f"{WEB_LIST}: this list is missing")
    except (ValueError, KeyError, TypeError) as error:
        problems.append(f"{WEB_LIST}: this list cannot be read ({error!r})")


def check_site(site, base, versions, public_files):
    """What is wrong with a built site, one line each."""
    problems = []
    check_page(site, public_files, problems)
    check_packs(site, base, problems)
    check_web_list(site, problems)
    for version in versions:
        require_file(site, f"{version}/{ENGLISH_FILE}", "the page", problems)
    return problems


class BuildError(Exception):
    pass


def run(command):
    """Runs a program, which prints its own progress and errors."""
    program = shutil.which(command[0])
    if program is None:
        raise BuildError(f"{command[0]} is not installed.")
    result = subprocess.run([program, *command[1:]], cwd=REPOSITORY, check=False)
    if result.returncode != 0:
        raise BuildError(f"{command[0]} failed, see its messages above.")


def files_below(folder):
    return [path.relative_to(folder).as_posix() for path in sorted(folder.rglob("*")) if path.is_file()]


def copy_page(page, site):
    """Puts the built page beside the packs, without replacing anything."""
    names = files_below(page)
    for name in names:
        target = site / name
        if target.exists():
            raise BuildError(f"{name}: the page and the packs both have this file.")
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(page / name, target)
    return len(names)


def build(output, translations, base):
    started = time.monotonic()

    def step(number, message):
        print(f"Step {number}/{STEPS}: {message} ({time.monotonic() - started:.1f} s)", flush=True)

    web = REPOSITORY / "web"
    step(1, "checking and building the packs")
    run([
        "cargo", "run", "--release", "--locked", "--manifest-path", str(REPOSITORY / "tool" / "Cargo.toml"),
        "-p", "aurora-lang-cli", "--",
        "--translations", str(translations), "publish", "--output", str(output), "--base-url", base,
    ])
    step(2, "building the page")
    run(["npm", "run", "build", "--prefix", str(web)])
    step(3, "putting the page beside the packs")
    print(f"  {copy_page(web / 'dist', output)} files copied", flush=True)
    step(4, "checking the site")
    versions = sorted(path.name for path in translations.iterdir() if path.is_dir())
    problems = check_site(output, base, versions, files_below(web / "public"))
    if problems:
        raise BuildError("\n".join([*problems, "The site is not complete, so it must not be published."]))
    print(f"Done: {len(files_below(output))} files in {output} ({time.monotonic() - started:.1f} s)")


def main():
    parser = argparse.ArgumentParser(description="Builds the site folder as it is published.")
    parser.add_argument("--output", type=Path, required=True, help="a new or empty folder")
    parser.add_argument("--base-url", default=BASE_URL, help="the address the site is published at")
    parser.add_argument("--translations", type=Path, default=REPOSITORY / "translations")
    arguments = parser.parse_args()
    base = arguments.base_url.rstrip("/") + "/"
    try:
        build(arguments.output.resolve(), arguments.translations.resolve(), base)
    except (BuildError, OSError) as error:
        print(error, file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
