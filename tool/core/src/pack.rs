//! Turns a translation into a pack and back.

use std::collections::BTreeMap;

use indexmap::IndexMap;
use serde_json::Value;

use crate::language_index::language_index;
use crate::line_breaks;
use crate::placeholders::{has_numbers, in_english_form, without_numbers};
use crate::version_rules::{has_positional_values, version_text};
use crate::xml::with_crlf;
use crate::{
    DETAILS_FILE, Details, Error, FLAG_FILE, Files, MAIN_SECTION, MAIN_TABLE, Result, Row,
    STRINGS_FILE, Source, Strings, Table, VERSION_TEXT, loose, package, shape, table,
};

pub use crate::version_rules::{file_extension, has_nameless_main, is_loose_table};
const TABLE_EXTENSION: &str = ".xus";
/// Between a section and the rest of a full name.
const SECTION_SEPARATOR: char = '.';
const BYTE_ORDER_MARK: &[u8] = b"\xef\xbb\xbf";

const DISPLAY_NAME_KEY: &str = "displayname";
const CODE_KEY: &str = "languagecode";
const TRANSLATOR_KEY: &str = "translator";
const VERSION_KEY: &str = "version";
const INDEX_KEY: &str = "index";
/// The translator without the credit's wording. Only packs with a credit have it, and
/// Aurora skips keys that it does not know.
const PLAIN_TRANSLATOR_KEY: &str = "plaintranslator";
/// Says that the Hebrew of the pack is stored in console order. Turned Hebrew looks like
/// typed Hebrew, so only packs with this key are turned back. Aurora skips it.
const HEBREW_TURNED_KEY: &str = "hebrewindisplayorder";

/// The English names of languages. A code with a region comes before its bare language.
const LANGUAGES: [(&str, &str); 26] = [
    ("ar", "Arabic"),
    ("bg", "Bulgarian"),
    ("cs", "Czech"),
    ("da", "Danish"),
    ("de", "German"),
    ("el", "Greek"),
    ("es-MX", "Spanish (Mexico)"),
    ("es-ES", "Spanish (Spain)"),
    ("es", "Spanish"),
    ("fi", "Finnish"),
    ("fr", "French"),
    ("he", "Hebrew"),
    ("hu", "Hungarian"),
    ("it", "Italian"),
    ("ja", "Japanese"),
    ("ko", "Korean"),
    ("nb", "Norwegian"),
    ("nl", "Dutch"),
    ("pl", "Polish"),
    ("pt-BR", "Portuguese (Brazil)"),
    ("pt", "Portuguese"),
    ("ru", "Russian"),
    ("sk", "Slovak"),
    ("sv", "Swedish"),
    ("tr", "Turkish"),
    ("uk", "Ukrainian"),
];
/// Chinese is named after its script, which the code gives directly or through a region.
const CHINESE: [(&str, &str); 6] = [
    ("zh-CHS", "Chinese (Simplified)"),
    ("zh-CHT", "Chinese (Traditional)"),
    ("zh-CN", "Chinese (Simplified)"),
    ("zh-TW", "Chinese (Traditional)"),
    ("zh-Hant", "Chinese (Traditional)"),
    ("zh", "Chinese"),
];

/// Every accented Latin letter that Unicode splits into a plain letter and marks.
const ACCENTED: [(char, &str); 50] = [
    (
        'A',
        "\u{c0}\u{c1}\u{c2}\u{c3}\u{c4}\u{c5}\u{100}\u{102}\u{104}\u{1cd}\u{1de}\u{1e0}\u{1fa}\u{200}\u{202}\u{226}\u{1e00}\u{1ea0}\u{1ea2}\u{1ea4}\u{1ea6}\u{1ea8}\u{1eaa}\u{1eac}\u{1eae}\u{1eb0}\u{1eb2}\u{1eb4}\u{1eb6}",
    ),
    ('B', "\u{1e02}\u{1e04}\u{1e06}"),
    ('C', "\u{c7}\u{106}\u{108}\u{10a}\u{10c}\u{1e08}"),
    ('D', "\u{10e}\u{1e0a}\u{1e0c}\u{1e0e}\u{1e10}\u{1e12}"),
    (
        'E',
        "\u{c8}\u{c9}\u{ca}\u{cb}\u{112}\u{114}\u{116}\u{118}\u{11a}\u{204}\u{206}\u{228}\u{1e14}\u{1e16}\u{1e18}\u{1e1a}\u{1e1c}\u{1eb8}\u{1eba}\u{1ebc}\u{1ebe}\u{1ec0}\u{1ec2}\u{1ec4}\u{1ec6}",
    ),
    ('F', "\u{1e1e}"),
    ('G', "\u{11c}\u{11e}\u{120}\u{122}\u{1e6}\u{1f4}\u{1e20}"),
    (
        'H',
        "\u{124}\u{21e}\u{1e22}\u{1e24}\u{1e26}\u{1e28}\u{1e2a}",
    ),
    (
        'I',
        "\u{cc}\u{cd}\u{ce}\u{cf}\u{128}\u{12a}\u{12c}\u{12e}\u{130}\u{1cf}\u{208}\u{20a}\u{1e2c}\u{1e2e}\u{1ec8}\u{1eca}",
    ),
    ('J', "\u{134}"),
    ('K', "\u{136}\u{1e8}\u{1e30}\u{1e32}\u{1e34}"),
    ('L', "\u{139}\u{13b}\u{13d}\u{1e36}\u{1e38}\u{1e3a}\u{1e3c}"),
    ('M', "\u{1e3e}\u{1e40}\u{1e42}"),
    (
        'N',
        "\u{d1}\u{143}\u{145}\u{147}\u{1f8}\u{1e44}\u{1e46}\u{1e48}\u{1e4a}",
    ),
    (
        'O',
        "\u{d2}\u{d3}\u{d4}\u{d5}\u{d6}\u{14c}\u{14e}\u{150}\u{1a0}\u{1d1}\u{1ea}\u{1ec}\u{20c}\u{20e}\u{22a}\u{22c}\u{22e}\u{230}\u{1e4c}\u{1e4e}\u{1e50}\u{1e52}\u{1ecc}\u{1ece}\u{1ed0}\u{1ed2}\u{1ed4}\u{1ed6}\u{1ed8}\u{1eda}\u{1edc}\u{1ede}\u{1ee0}\u{1ee2}",
    ),
    ('P', "\u{1e54}\u{1e56}"),
    (
        'R',
        "\u{154}\u{156}\u{158}\u{210}\u{212}\u{1e58}\u{1e5a}\u{1e5c}\u{1e5e}",
    ),
    (
        'S',
        "\u{15a}\u{15c}\u{15e}\u{160}\u{218}\u{1e60}\u{1e62}\u{1e64}\u{1e66}\u{1e68}",
    ),
    ('T', "\u{162}\u{164}\u{21a}\u{1e6a}\u{1e6c}\u{1e6e}\u{1e70}"),
    (
        'U',
        "\u{d9}\u{da}\u{db}\u{dc}\u{168}\u{16a}\u{16c}\u{16e}\u{170}\u{172}\u{1af}\u{1d3}\u{1d5}\u{1d7}\u{1d9}\u{1db}\u{214}\u{216}\u{1e72}\u{1e74}\u{1e76}\u{1e78}\u{1e7a}\u{1ee4}\u{1ee6}\u{1ee8}\u{1eea}\u{1eec}\u{1eee}\u{1ef0}",
    ),
    ('V', "\u{1e7c}\u{1e7e}"),
    ('W', "\u{174}\u{1e80}\u{1e82}\u{1e84}\u{1e86}\u{1e88}"),
    ('X', "\u{1e8a}\u{1e8c}"),
    (
        'Y',
        "\u{dd}\u{176}\u{178}\u{232}\u{1e8e}\u{1ef2}\u{1ef4}\u{1ef6}\u{1ef8}",
    ),
    ('Z', "\u{179}\u{17b}\u{17d}\u{1e90}\u{1e92}\u{1e94}"),
    (
        'a',
        "\u{e0}\u{e1}\u{e2}\u{e3}\u{e4}\u{e5}\u{101}\u{103}\u{105}\u{1ce}\u{1df}\u{1e1}\u{1fb}\u{201}\u{203}\u{227}\u{1e01}\u{1ea1}\u{1ea3}\u{1ea5}\u{1ea7}\u{1ea9}\u{1eab}\u{1ead}\u{1eaf}\u{1eb1}\u{1eb3}\u{1eb5}\u{1eb7}",
    ),
    ('b', "\u{1e03}\u{1e05}\u{1e07}"),
    ('c', "\u{e7}\u{107}\u{109}\u{10b}\u{10d}\u{1e09}"),
    ('d', "\u{10f}\u{1e0b}\u{1e0d}\u{1e0f}\u{1e11}\u{1e13}"),
    (
        'e',
        "\u{e8}\u{e9}\u{ea}\u{eb}\u{113}\u{115}\u{117}\u{119}\u{11b}\u{205}\u{207}\u{229}\u{1e15}\u{1e17}\u{1e19}\u{1e1b}\u{1e1d}\u{1eb9}\u{1ebb}\u{1ebd}\u{1ebf}\u{1ec1}\u{1ec3}\u{1ec5}\u{1ec7}",
    ),
    ('f', "\u{1e1f}"),
    ('g', "\u{11d}\u{11f}\u{121}\u{123}\u{1e7}\u{1f5}\u{1e21}"),
    (
        'h',
        "\u{125}\u{21f}\u{1e23}\u{1e25}\u{1e27}\u{1e29}\u{1e2b}\u{1e96}",
    ),
    (
        'i',
        "\u{ec}\u{ed}\u{ee}\u{ef}\u{129}\u{12b}\u{12d}\u{12f}\u{1d0}\u{209}\u{20b}\u{1e2d}\u{1e2f}\u{1ec9}\u{1ecb}",
    ),
    ('j', "\u{135}\u{1f0}"),
    ('k', "\u{137}\u{1e9}\u{1e31}\u{1e33}\u{1e35}"),
    ('l', "\u{13a}\u{13c}\u{13e}\u{1e37}\u{1e39}\u{1e3b}\u{1e3d}"),
    ('m', "\u{1e3f}\u{1e41}\u{1e43}"),
    (
        'n',
        "\u{f1}\u{144}\u{146}\u{148}\u{1f9}\u{1e45}\u{1e47}\u{1e49}\u{1e4b}",
    ),
    (
        'o',
        "\u{f2}\u{f3}\u{f4}\u{f5}\u{f6}\u{14d}\u{14f}\u{151}\u{1a1}\u{1d2}\u{1eb}\u{1ed}\u{20d}\u{20f}\u{22b}\u{22d}\u{22f}\u{231}\u{1e4d}\u{1e4f}\u{1e51}\u{1e53}\u{1ecd}\u{1ecf}\u{1ed1}\u{1ed3}\u{1ed5}\u{1ed7}\u{1ed9}\u{1edb}\u{1edd}\u{1edf}\u{1ee1}\u{1ee3}",
    ),
    ('p', "\u{1e55}\u{1e57}"),
    (
        'r',
        "\u{155}\u{157}\u{159}\u{211}\u{213}\u{1e59}\u{1e5b}\u{1e5d}\u{1e5f}",
    ),
    (
        's',
        "\u{15b}\u{15d}\u{15f}\u{161}\u{219}\u{1e61}\u{1e63}\u{1e65}\u{1e67}\u{1e69}",
    ),
    (
        't',
        "\u{163}\u{165}\u{21b}\u{1e6b}\u{1e6d}\u{1e6f}\u{1e71}\u{1e97}",
    ),
    (
        'u',
        "\u{f9}\u{fa}\u{fb}\u{fc}\u{169}\u{16b}\u{16d}\u{16f}\u{171}\u{173}\u{1b0}\u{1d4}\u{1d6}\u{1d8}\u{1da}\u{1dc}\u{215}\u{217}\u{1e73}\u{1e75}\u{1e77}\u{1e79}\u{1e7b}\u{1ee5}\u{1ee7}\u{1ee9}\u{1eeb}\u{1eed}\u{1eef}\u{1ef1}",
    ),
    ('v', "\u{1e7d}\u{1e7f}"),
    (
        'w',
        "\u{175}\u{1e81}\u{1e83}\u{1e85}\u{1e87}\u{1e89}\u{1e98}",
    ),
    ('x', "\u{1e8b}\u{1e8d}"),
    (
        'y',
        "\u{fd}\u{ff}\u{177}\u{233}\u{1e8f}\u{1e99}\u{1ef3}\u{1ef5}\u{1ef7}\u{1ef9}",
    ),
    ('z', "\u{17a}\u{17c}\u{17e}\u{1e91}\u{1e93}\u{1e95}"),
];
/// Marks that follow a letter when an accented letter is stored in two parts.
const COMBINING_MARKS: std::ops::RangeInclusive<char> = '\u{300}'..='\u{36f}';

/// Builds the file for Aurora: the `.xzp`, or for 0.1 and 0.2 a `.zip` with the main table
/// alone. `file_extension` says which. The main texts are written sorted by name, without
/// names before 0.7, and before 0.5 placeholders are written without numbers.
pub fn build(source: &Source) -> Result<Vec<u8>> {
    let mut sections: BTreeMap<&str, BTreeMap<&str, &str>> = BTreeMap::new();
    for (name, value) in &source.strings {
        let (section, row) = name
            .split_once(SECTION_SEPARATOR)
            .filter(|(section, _)| is_section(section))
            .ok_or_else(|| Error::BadXml {
                file: STRINGS_FILE.to_string(),
                reason: format!(
                    "the text \"{name}\" cannot be stored in a pack, because its name must start like the English names, such as \"{MAIN_SECTION}.\""
                ),
            })?;
        sections.entry(section).or_default().insert(row, value);
    }
    let version = &source.details.version;
    let Some(main) = sections.get_mut(MAIN_SECTION) else {
        return Err(Error::MissingFile(MAIN_TABLE));
    };
    // Aurora refuses a pack whose version text is not its own, so it is never taken over.
    if let Some((_, row)) = VERSION_TEXT.split_once(SECTION_SEPARATOR) {
        main.insert(row, version_text(version));
    }

    let mut has_turned_hebrew = shape::turns_as_hebrew(&source.details.display_name);
    if is_loose_table(version) {
        sections.retain(|section, _| *section == MAIN_SECTION);
    }
    let mut files = Files::new();
    for (section, texts) in sections {
        let is_main = section == MAIN_SECTION;
        let file = if is_main {
            MAIN_TABLE.to_string()
        } else {
            format!("{section}{TABLE_EXTENSION}")
        };
        let has_names = !(is_main && has_nameless_main(version));
        let rows = texts
            .into_iter()
            .map(|(name, value)| {
                let value = with_crlf(value);
                has_turned_hebrew |= shape::turns_as_hebrew(&value);
                let mut value =
                    line_breaks::draw(&format!("{section}{SECTION_SEPARATOR}{name}"), &value);
                if has_positional_values(version) {
                    value = without_numbers(&value);
                    // Aurora would show the number and fill in the wrong values.
                    if has_numbers(&value) {
                        return Err(Error::PlaceholderOrder {
                            name: format!("{section}{SECTION_SEPARATOR}{name}"),
                            version: version.to_string(),
                        });
                    }
                }
                Ok(Row {
                    name: has_names.then(|| name.to_string()),
                    value,
                })
            })
            .collect::<Result<_>>()?;
        let data = table::write(&file, &Table { has_names, rows })?;
        if is_main && is_loose_table(version) {
            return loose::write(&source.details, &data);
        }
        files.insert(file, data);
    }
    files.insert(
        DETAILS_FILE.to_string(),
        language_data(&source.details, has_turned_hebrew),
    );
    // Without a picture Aurora shows its own stand-in.
    if !source.flag.is_empty() {
        files.insert(FLAG_FILE.to_string(), source.flag.clone());
    }
    package::write(&format!("the {} pack", source.details.language), &files)
}

/// The plain table that Aurora 0.1 and 0.2 load: the one that `build` puts in their zip.
pub fn build_table(source: &Source) -> Result<Vec<u8>> {
    let version = &source.details.version;
    if !is_loose_table(version) {
        return Err(Error::NoPlainTable {
            version: version.to_string(),
        });
    }
    plain_table(&build(source)?)
}

/// The plain table in a zip file that `build` made.
pub fn plain_table(built: &[u8]) -> Result<Vec<u8>> {
    loose::table_data("the built zip file", built)
}

/// The name that Aurora 0.1 and 0.2 look for, such as `AuroraLang[SV-SE].xus`.
pub fn table_file_name(code: &str, version: &str) -> Result<String> {
    loose::file_name(code, version)
}

/// Reads only the details, for example to learn which English texts `extract` needs.
pub fn details(file: &str, data: &[u8]) -> Result<Details> {
    if loose::is_loose(data) {
        return loose::details(file, &loose::read_table(file, data)?.rows);
    }
    read_details(file, &package::read(file, data)?)
}

/// The files of a pack that `extract` does not carry over.
pub fn left_out(file: &str, data: &[u8]) -> Result<Vec<String>> {
    if loose::is_loose(data) {
        return loose::left_out(file, data);
    }
    let is_read = |name: &str| {
        table_stem(name).is_some()
            || name.eq_ignore_ascii_case(DETAILS_FILE)
            || name.eq_ignore_ascii_case(FLAG_FILE)
    };
    Ok(package::read(file, data)?
        .into_keys()
        .filter(|name| !is_read(name))
        .collect())
}

/// Takes a pack apart, or a loose table of 0.1 and 0.2. `english` names the main texts of
/// those that store them without names. A loose table has no translator and no flag, and a
/// pack may lack its flag. What is missing stays empty.
pub fn extract(file: &str, data: &[u8], english: Option<&Strings>) -> Result<Source> {
    if loose::is_loose(data) {
        return extract_loose(file, data, english);
    }
    let files = package::read(file, data)?;
    let mut details = read_details(file, &files)?;
    let is_hebrew_turned = is_hebrew_turned(file, &files)?;
    details.display_name = shape::undraw(&details.display_name, is_hebrew_turned);
    // Aurora takes a pack without a flag, so it opens like any other and the check asks for one.
    let flag = find(&files, FLAG_FILE)
        .map(<[u8]>::to_vec)
        .unwrap_or_default();
    find(&files, MAIN_TABLE)?;

    let mut texts = Strings::new();
    for (name, content) in &files {
        let Some(stem) = table_stem(name) else {
            continue;
        };
        let section = section_of(file, name, stem)?;
        let label = format!("{file}: {name}");
        let read = table::read(&label, content)?;
        let row_names: Vec<String> = if read.has_names {
            read.rows
                .iter()
                .filter_map(|row| row.name.clone())
                .collect()
        } else if section == MAIN_SECTION {
            english_main_names(&details.version, english, read.rows.len())?
        } else {
            return Err(Error::NamelessTable {
                file: file.to_string(),
                table: name.clone(),
            });
        };
        for (row_name, row) in row_names.into_iter().zip(read.rows) {
            let full_name = format!("{section}{SECTION_SEPARATOR}{row_name}");
            if texts.contains_key(&full_name) {
                return Err(Error::DuplicateText {
                    file: label,
                    name: full_name,
                });
            }
            let value = typed_value(&full_name, row.value, english, is_hebrew_turned);
            texts.insert(full_name, value);
        }
    }

    Ok(Source {
        details,
        strings: in_english_order(texts, english),
        flag,
    })
}

fn extract_loose(file: &str, data: &[u8], english: Option<&Strings>) -> Result<Source> {
    let read = loose::read_table(file, data)?;
    let details = loose::details(file, &read.rows)?;
    let names = english_main_names(&details.version, english, read.rows.len())?;
    let is_hebrew_turned = false;
    let mut texts = Strings::new();
    for (name, row) in names.into_iter().zip(read.rows) {
        let full_name = format!("{MAIN_SECTION}{SECTION_SEPARATOR}{name}");
        let value = typed_value(&full_name, row.value, english, is_hebrew_turned);
        texts.insert(full_name, value);
    }
    Ok(Source {
        details,
        strings: in_english_order(texts, english),
        flag: Vec::new(),
    })
}

/// What the typed `text` of `name` reads as with its placeholders written the way `english`
/// has them. A text whose values do not match the English in kind and order stays.
pub fn typed_form(name: &str, text: &str, english: &str) -> String {
    let english = Strings::from_iter([(name.to_string(), english.to_string())]);
    in_typed_form(name, text.to_string(), Some(&english))
}

/// A typed text with its placeholders written the way the English has them. Aurora takes
/// plain values in the order they are stored, so the change is made there.
pub(crate) fn in_typed_form(name: &str, value: String, english: Option<&Strings>) -> String {
    let Some(original) = english.and_then(|english| english.get(name)) else {
        return value;
    };
    let is_hebrew = shape::turns_as_hebrew(&value);
    let drawn = shape::draw(&value);
    let changed = in_english_form(&drawn, original);
    if changed == drawn {
        return value;
    }
    shape::undraw(&changed, is_hebrew)
}

/// A text of a pack as a translator types it, with its placeholders written the way the
/// English of the version has them.
pub(crate) fn typed_value(
    name: &str,
    mut value: String,
    english: Option<&Strings>,
    is_hebrew_turned: bool,
) -> String {
    if let Some(original) = english.and_then(|english| english.get(name)) {
        value = in_english_form(&value, original);
    }
    // Packs hold right-to-left text the way the console draws it.
    line_breaks::undraw(name, &value, is_hebrew_turned)
}

/// Whether a part of a name can be the name of a table.
fn is_section(section: &str) -> bool {
    let is_forbidden = |character: char| {
        character.is_control() || matches!(character, '/' | '\\' | SECTION_SEPARATOR)
    };
    let is_same = |other: &str| section.eq_ignore_ascii_case(other);
    !section.is_empty()
        && !section.contains(is_forbidden)
        && (section == MAIN_SECTION || !is_same(MAIN_SECTION))
        && !table_stem(MAIN_TABLE).is_some_and(is_same)
}

/// The name of a table without its extension, or `None` for other files.
pub(crate) fn table_stem(file: &str) -> Option<&str> {
    let (stem, extension) =
        file.split_at_checked(file.len().checked_sub(TABLE_EXTENSION.len())?)?;
    extension
        .eq_ignore_ascii_case(TABLE_EXTENSION)
        .then_some(stem)
}

/// The section that a table of a pack holds.
pub(crate) fn section_of<'a>(file: &str, table: &str, stem: &'a str) -> Result<&'a str> {
    if table.eq_ignore_ascii_case(MAIN_TABLE) {
        return Ok(MAIN_SECTION);
    }
    if is_section(stem) && !stem.eq_ignore_ascii_case(MAIN_SECTION) {
        return Ok(stem);
    }
    Err(Error::BadPackage {
        file: file.to_string(),
        reason: format!("it has a table with the unusable name {table:?}"),
    })
}

/// A file of the pack, in any letter case.
fn find<'a>(files: &'a Files, wanted: &'static str) -> Result<&'a [u8]> {
    files
        .iter()
        .find(|(name, _)| name.eq_ignore_ascii_case(wanted))
        .map(|(_, content)| content.as_slice())
        .ok_or(Error::MissingFile(wanted))
}

/// The row names for a main table that has none: the English ones, sorted.
pub(crate) fn english_main_names(
    version: &str,
    english: Option<&Strings>,
    count: usize,
) -> Result<Vec<String>> {
    let nameless = |reason: String| Error::NamelessTexts {
        version: version.to_string(),
        reason,
    };
    let english = english.ok_or_else(|| nameless("no English texts were given".to_string()))?;
    let mut names: Vec<String> = english
        .keys()
        .filter_map(|name| name.split_once(SECTION_SEPARATOR))
        .filter(|(section, _)| *section == MAIN_SECTION)
        .map(|(_, row)| row.to_string())
        .collect();
    if names.len() != count {
        return Err(nameless(format!(
            "the pack has {count} main texts and the English file has {}",
            names.len()
        )));
    }
    names.sort();
    Ok(names)
}

/// The texts in the order of the English file, followed by those it does not have.
pub(crate) fn in_english_order(texts: Strings, english: Option<&Strings>) -> Strings {
    let Some(english) = english else {
        return texts;
    };
    let mut ordered: Strings = english
        .keys()
        .filter_map(|name| texts.get_key_value(name))
        .map(|(name, value)| (name.clone(), value.clone()))
        .collect();
    ordered.extend(
        texts
            .into_iter()
            .filter(|(name, _)| !english.contains_key(name)),
    );
    ordered
}

/// The contents of `language.dat`, with its fields in the order Aurora's own packs use.
fn language_data(details: &Details, has_turned_hebrew: bool) -> Vec<u8> {
    let translator = details.credit.as_ref().unwrap_or(&details.translator);
    let mut fields: IndexMap<&str, Value> = IndexMap::from([
        (
            DISPLAY_NAME_KEY,
            Value::from(shape::draw(&details.display_name)),
        ),
        (CODE_KEY, Value::from(details.code.as_str())),
        (TRANSLATOR_KEY, Value::from(translator.as_str())),
        (VERSION_KEY, Value::from(details.version.as_str())),
        (INDEX_KEY, Value::from(language_index(&details.code))),
    ]);
    if details.credit.is_some() {
        fields.insert(
            PLAIN_TRANSLATOR_KEY,
            Value::from(details.translator.as_str()),
        );
    }
    if has_turned_hebrew {
        fields.insert(HEBREW_TURNED_KEY, Value::from(has_turned_hebrew));
    }
    // Text and numbers under text keys can always be written as JSON.
    serde_json::to_vec(&fields).expect("language.dat can be written")
}

fn bad_details(file: &str, reason: String) -> Error {
    Error::BadDetails {
        file: format!("{file}: {DETAILS_FILE}"),
        reason,
    }
}

/// What `language.dat` holds.
fn language_fields(file: &str, files: &Files) -> Result<Value> {
    let data = find(files, DETAILS_FILE)?;
    let data = data.strip_prefix(BYTE_ORDER_MARK).unwrap_or(data);
    serde_json::from_slice(data).map_err(|error| bad_details(file, error.to_string()))
}

fn is_hebrew_turned(file: &str, files: &Files) -> Result<bool> {
    match language_fields(file, files)?.get(HEBREW_TURNED_KEY) {
        None => Ok(false),
        Some(Value::Bool(is_turned)) => Ok(*is_turned),
        Some(_) => Err(bad_details(
            file,
            format!("\"{HEBREW_TURNED_KEY}\" is neither true nor false"),
        )),
    }
}

fn read_details(file: &str, files: &Files) -> Result<Details> {
    let bad = |reason: String| bad_details(file, reason);
    let fields = language_fields(file, files)?;
    let text = |key: &str| {
        fields
            .get(key)
            .and_then(Value::as_str)
            .map(str::to_string)
            .ok_or_else(|| bad(format!("it has no text called \"{key}\"")))
    };

    let code = text(CODE_KEY)?;
    let name = text(TRANSLATOR_KEY)?;
    // Packs made by other tools only have the shown name.
    let translator = if fields.get(PLAIN_TRANSLATOR_KEY).is_some() {
        text(PLAIN_TRANSLATOR_KEY)?
    } else {
        plain(&name)
    };
    Ok(Details {
        language: language_name(&code),
        display_name: text(DISPLAY_NAME_KEY)?,
        credit: (translator != name).then_some(name),
        translator,
        version: text(VERSION_KEY)?,
        code,
        source: None,
        same_as_english: Vec::new(),
    })
}

/// The English name for a language code, or the code itself.
pub(crate) fn language_name(code: &str) -> String {
    let language = code.split('-').next().unwrap_or(code);
    let known = |wanted: &str| {
        LANGUAGES
            .iter()
            .chain(&CHINESE)
            .find(|(known, _)| known.eq_ignore_ascii_case(wanted))
            .map(|(_, name)| name.to_string())
    };
    known(code)
        .or_else(|| known(language))
        .unwrap_or_else(|| code.to_string())
}

/// The text with accented Latin letters replaced by their plain letters. Other characters stay,
/// so that the check can ask the translator how to write them.
pub(crate) fn plain(text: &str) -> String {
    let mut out = String::new();
    for character in text.chars() {
        if COMBINING_MARKS.contains(&character)
            && out.ends_with(|before: char| before.is_ascii_alphabetic())
        {
            continue;
        }
        let base = ACCENTED
            .iter()
            .find(|(_, accented)| accented.contains(character))
            .map_or(character, |&(base, _)| base);
        out.push(base);
    }
    out
}
