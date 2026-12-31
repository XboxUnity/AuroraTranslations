# Aurora Translations

Translations of the Aurora dashboard for Xbox 360, and the tools that make them.

**[Open the translation page](https://xboxunity.github.io/AuroraTranslations/)**

The page works in your browser. Your files stay on your computer until you share them.

**Only want a translation?** Choose your Aurora version on the first screen and select **Download** on your language. "How to install" above the list says what to do with the file, for that version.

## How to translate

A translation is three files:

| File | What it holds |
| --- | --- |
| `strings.xml` | the texts |
| `details.json` | the language and your name |
| `flag.png` | the flag shown in Aurora |

1. **Open the [page](https://xboxunity.github.io/AuroraTranslations/).**
2. **Start or continue.** The first screen lists the translations kept in your browser, and under them:
   - Published: under "Choose a language to work on", choose your Aurora version and pick a language.
   - New: choose "Start a new one", then the version and the language. A translation only loads in the version it was made for.
   - Your own files: choose "Open a file", or drop onto the page an `.xzp` pack, a `.zip` with your source files, or the three files `strings.xml`, `details.json` and `flag.png`. In a zip they may be at the top or in one folder. Old translations open too, also an `.xus` file or an old `.xml` file, and the page says what was missing or repaired.
3. **Edit.** Fill in your name, the language and the flag under "Details and flag". The list shows the English beside your translation: pick a text, write the translation and choose "Finish and go on". "To do", "Finished" and "Problems" above the list narrow it down, and "Problems" also says what else needs fixing. The page keeps your work in your browser as you go. "Help" has the keyboard shortcuts (F1 and Shift+F1). When there is another translation to compare with, such as yours for an earlier version or your other language, the text from it is shown with a "Use it" button.
4. **Export.** Under "Export", get the language pack (`.xzp`) to try it. "Source files (.zip)" gives you a copy of your own with the three files, which the page opens again. Each of the three files can also be exported on its own.
5. **Test it on your console** (below).
6. **Share it.** Choose "Share". It copies your translation as text and opens a page on GitHub: paste the text into the large field and submit. If the translation is too long to paste, the page saves it as a file to attach instead. You need a free GitHub account, and nothing is sent until you submit. The translation is checked automatically, and the answer is posted on the page you submitted. To change something, edit what you submitted until it is published. After that, share the translation again.

If you continue someone else's translation, write your own name under "Translator" in "Details and flag". The one you started from stays credited in the name shown in Aurora.

## What to change and what to leave alone

**Change** the words, their order and the punctuation, so that it reads naturally in your language.

**Do not change:**

- Placeholders, such as `%1$s`. Aurora puts a name or a number where a placeholder is: `%1$s` is a name or other text, `%1$d` a whole number, `%1$4.2f` a number with decimals.
- `%%`, which shows one % sign. Keep both.
- The number and order of the lines in a list.
- Spaces at the start or end of a text.
- Names such as Aurora, Xbox 360 and Kinect, and file names such as Main.lua.

Older Aurora versions have stricter rules, such as keeping the order of placeholders before 0.5: see [older versions](docs/design.md#older-versions).

The English `Scanning %1$s...` is shown by Aurora as `Scanning Halo 3...`. A Swedish translation:

| Translation | Right or wrong |
| --- | --- |
| `Skannar %1$s...` | Right |
| `Skannar % 1$s...` | Wrong: a space inside |
| `Skannar %1$...` | Wrong: the last letter is missing |
| `Skannar...` | Wrong: the name is gone |

### Moving placeholders

The number says which value goes there. Move the whole placeholder, and keep its number.

Here `%1$s` is the skin, Blue Glow, and `%2$s` is who made it, Anna.

| Text | Aurora shows | Right or wrong |
| --- | --- | --- |
| `Delete %1$s by %2$s?` | Delete Blue Glow by Anna? | The English |
| `By %2$s: delete %1$s?` | By Anna: delete Blue Glow? | Right: moved, with their numbers |
| `By %1$s: delete %2$s?` | By Blue Glow: delete Anna? | Wrong: the numbers were changed to follow the new order |

**Length:** keep it about as long as the English, since the console has limited space. Try it on a console if you can.

A text that is the same in your language, such as OK, can be marked finished as it is. The box in the check mark column marks one text, and "Same for all" marks every unchanged text with the same English.

**If you are unsure,** leave the text in English and do not mark it finished. Aurora then shows the English.

## A new Aurora version

You do not start over when a new Aurora comes out. On the page, open the old translation and choose "Upgrade to Aurora" in the notice above the list, under "More" or on its card. `aurora-lang upgrade` copies a translation to the newer version and keeps the work that is done:

```
aurora-lang upgrade translations/0.6/sv-SE_Sopor --to 0.7 --output my-translation
```

A text keeps its translation when its name and English are the same, or when exactly the same English was translated in one way. Changed and new texts are left to do, and the old translation is shown beside them. The old translation is not changed. If you already have one for the new version, only its missing texts are filled in; `--separate` makes a separate copy.

## Test a pack on your console

1. Copy the `.xzp` file into the folder `Media\Locales` inside Aurora's folder.
2. In Aurora, open **Settings**, then **Language**.
3. Choose **Change** and pick your translation in the **Select Language** list.
4. Restart Aurora.

These are the English names. They differ if Aurora is already set to another language.

## The translations

The published translations are listed on the [page](https://xboxunity.github.io/AuroraTranslations/) under "Choose a language to work on", where each one can be downloaded: an `.xzp` pack, or for Aurora 0.1 and 0.2 a `.zip` to unpack in Aurora's folder. Their files are in the [translations folder](translations), one folder for each Aurora version.

## For developers

| Folder | What it holds |
| --- | --- |
| `translations/<version>/` | the English texts (`EN-US.xml`) and one folder for each translation |
| `tool/core` | reads, checks and builds language packs |
| `tool/cli` | the `aurora-lang` command line tool |
| `tool/wasm` | the same code for the web page |
| `web/` | the web page |
| `.github/` | checks, publishing and releases |
| `docs/` | the design |

### Build from source

You need [Rust](https://rustup.rs) 1.99.1 (the version the checks use) and [Node.js](https://nodejs.org) 26.

The page also needs the WebAssembly target and `wasm-bindgen`. The version of `wasm-bindgen` must be the one in `tool/Cargo.lock`:

```sh
rustup target add wasm32-unknown-unknown
cargo install --locked --version 0.2.132 wasm-bindgen-cli
npm ci --prefix web
npm run dev --prefix web
```

`npm run build --prefix web` writes the page to `web/dist`. `npm test --prefix web` and `npm run e2e --prefix web` (needs Google Chrome) run the tests.

To build the whole site as it is published, with Python 3:

```sh
python .github/scripts/build_site.py --output dist/site
```

### Command line tool

Build it with `cargo build --release --manifest-path tool/Cargo.toml -p aurora-lang-cli`. The program is then in `tool/target/release`. Run it from the top folder of this repository, or point `--translations` at the `translations` folder.

```sh
# Make a pack from a translation
aurora-lang build translations/0.7/sv-SE_Sopor --output sv-SE_Sopor.xzp

# Turn a pack, or a translation somebody shared, back into the three files
aurora-lang extract sv-SE_Sopor.xzp --output my-translation

# Report what is wrong or missing (use --all for every translation)
aurora-lang check translations/0.7/sv-SE_Sopor

# Build every pack and the download lists
aurora-lang publish --output site --base-url https://xboxunity.github.io/AuroraTranslations/
```

For Aurora 0.1 and 0.2, `build` writes the `.xus` file that Aurora loads when the output ends in `.xus`, and a zip to unpack in Aurora's folder when it ends in `.zip`. For 0.3 and later the output is an `.xzp` pack.

`extract` opens `.xzp` packs, the `.xus` files of Aurora 0.1 and 0.2, the XML files of the old translation tool and `.zip` files with any of these. A `.rar` file has to be unpacked first. It reads what it can of a damaged file and says what it skipped. When a zip file holds more than one translation, choose one with `--pick`, and when a file does not say which Aurora version it is for, choose it with `--for`.

## Help wanted

Some translations have a text that needs someone who speaks the language. They are listed in [docs/help-wanted.md](docs/help-wanted.md).

## For maintainers

### Settings the repository needs

- **Pages:** the source is "GitHub Actions".
- **Actions, workflow permissions:** "Allow GitHub Actions to create and approve pull requests" is on. Without it, shared translations get no pull request.
- **Label:** `translation` exists. Without it, shared translations are not read and nobody gets an answer.
- **Rules for `master`:** require the check `validate`, require branches to be up to date, and dismiss approvals when new commits arrive.
- **Squash merging:** the commit message is the pull request's title only.

### When someone shares a translation

1. The issue is read and checked, and becomes a pull request.
2. On the pull request, select "Approve workflows to run". GitHub asks for this again after every edit.
3. Look at the flag and at who sent it. When a published translation is changed, the pull request shows each changed text next to the English, so ask someone who speaks the language to compare them. Anyone can type any translator's name, so compare the GitHub account when a published translation is changed.
4. Merge it. The packs and the lists are published within minutes.

Two issues for the same translation give two pull requests. After one is merged, the other needs its translator to share again.

### A new Aurora version

Add `translations/<version>/EN-US.xml` with Aurora's own English texts. Publishing names the version in `translations.json`, and the page offers it from there.

When an existing `EN-US.xml` changes, translations started before that are refused when they are shared. The answer tells the translator to open their translation on the page again and share it once more.

### Releasing the command line tool

Set the version in `tool/Cargo.toml`, merge it, and push the tag `v<version>`.

## Credits and licence

Translations belong to their translators, whose names, and links where known, are in the `details.json` of each translation.

The original tool was made for XboxUnity's [AuroraTranslationTool](https://github.com/XboxUnity/AuroraTranslationTool) repository.

The code in `tool/` and `web/` is released under the [Unlicense](LICENSE). The translations are not covered by it: they remain their translators' work.
