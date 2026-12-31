# How Aurora Translations works

One repository holds every translation of Aurora and the tools that make them. Anyone can translate in the browser, and each merged translation is built and published automatically.

## From a translator to a console

1. **Translate** on the page, or by editing `strings.xml`.
2. **Share:** the page copies the translation as compressed text, and the translator pastes it into a prepared GitHub issue. The page needs no server and no sign-in.
3. **Check:** a workflow reads the issue, checks the translation and opens a pull request that credits the translator. The job that reads the text cannot change anything, and the job that can runs nothing from it.
4. **Publish:** a merge builds every pack and the lists, and puts them on GitHub Pages together with the page.
5. **Install:** the Language Pack Downloader on the console reads the lists.

## Decisions

- **Git holds sources, not finished packs.** The build uses the tool from the same commit, so a change to the tool is tested against every translation.
- **Each version has one source of truth:** `translations/<version>/EN-US.xml`, Aurora's own English texts for that version. Text names and English wording come only from there.
- **Several translators can offer the same language.** Each has a folder of their own, and the lists show each one by name.
- **One core, three uses:** the command line tool, the page (as WebAssembly) and the workflows run the same Rust code, so they agree on what is right.
- **Licences are per folder:** the tools are in the public domain, and each translation belongs to its translator.

## How much is translated

`tool/core` counts it for the page, `check`, `receive` and the published lists. A text counts when its English has a word to translate. It is done when it is not empty and differs from the English, when the translator marked it as the same in their language (`sameAsEnglish` in `details.json`, not put in the pack), or when at least half of five or more published translations of the version keep the English. `publish` writes the last names to `translations.json` for the page.

## The pack format

- A pack (`.xzp`) holds a table of texts for each part of Aurora, `language.dat` with the details, and the flag. Aurora only loads a pack made for its own version.
- Packs before 0.7 store their main texts without names, sorted by name, so an extra or missing text would shift the others. The names come back from that version's `EN-US.xml`. 0.7 packs store the names. The tool writes each version in its own format.
- Aurora draws text from left to right, letter by letter. Arabic, Farsi and Hebrew texts are therefore stored in display order, Arabic and Farsi also joined. The tool turns them into normal text when a pack is opened and back when it is built. Turned Hebrew looks like typed Hebrew, so a built pack says in `language.dat` that its Hebrew was turned, and only such a pack is turned back.
- Aurora formats some texts with values. Their placeholders, such as `%1$s`, must match the English ones.
- A placeholder is written as in the English: with its number when the English has one, without when it has none. The only English text of 0.5 to 0.7 without a number is `IDS_GAMEBROWSER_TEMPLATE_SEARCHTERM`.
- Opening a pack writes each placeholder the way the English of its version does, adding or removing numbers, when the kinds of value match. Otherwise the text stays as it is for the check.
- A build always writes the version text itself, and leaves out a missing flag, for which Aurora shows a stand-in picture.
- There are two checks. Building a pack for one's own console only stops at what Aurora would refuse or show wrongly. Sharing and publishing also need what the download lists need: a flag, a folder name and a translator in plain letters.

### Opening files

Opening is as forgiving as it can be, since the texts are what matters: nothing beside them stops a file from opening. A damaged part is skipped and named and the rest is kept. Missing details are taken from the `IDS_LOCALE_*` texts or left for the translator, and a missing flag is taken from another translation of the same language, never of another country. Building and publishing still check everything.

Aurora wraps a long text in a message box itself and would put the lines of a turned text in the wrong order, so building breaks such a right-to-left text into lines before it is turned. The added break is a space and a line feed, which tells it apart from the translator's own breaks (CR LF), and opening a pack takes it out again.

### Upgrading to a newer version

The rules are in the core, for the page and `aurora-lang upgrade` alike. A text is carried over under the same name with the same English, or, when the name is new, when exactly the same English was translated in one way; English that differs only in placeholder numbers counts as the same. Everything else stays as the English, with the old translation offered beside it, and so does a carried text that the check would refuse.

### Older versions

Each rule holds for every version before the one in the first column.

| Before | What differs |
| --- | --- |
| 0.7 | The main texts are stored without names, as above. |
| 0.5 | Aurora takes the values of a text in the order they stand in, so a translation cannot reorder them. The sources keep the numbers, packs are built without them (`%s`), and opening a pack numbers them again. |
| 0.3 | There is no pack, skin texts or flag, only the main table in `Media/Locales/<CODE>/AuroraLang[<CODE>].xus`. It is built as that `.xus` file, or as a `.zip` to unpack in Aurora's folder, which is what gets published, and only for the console's own languages. The translator and the flag cannot be read from it. The console script installs packs only, so its lists leave these versions out. |

Aurora 0.1 writes its version as `0.01` in `IDS_LOCALE_VERSION`.

## Not included

- Signing in to GitHub from the page.
- Translating the utility scripts.
