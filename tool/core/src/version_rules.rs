//! What differs between the Aurora versions.

/// The first version (major, minor) whose main texts are stored with names.
const FIRST_NAMED_VERSION: (u32, u32) = (0, 7);
/// The first version whose values can be taken by number, so that a translation may move
/// them.
const FIRST_NUMBERED_VERSION: (u32, u32) = (0, 5);
/// The first version that reads a language pack. Older ones read the main table on its own.
const FIRST_PACKED_VERSION: (u32, u32) = (0, 3);
/// Between the major and the minor number of a version.
const VERSION_SEPARATOR: char = '.';
/// The one version whose files write it another way, as its name and as its version text.
const VERSION_WRITTEN_OTHERWISE: (&str, &str) = ("0.1", "0.01");
const PACK_EXTENSION: &str = ".xzp";
const LOOSE_EXTENSION: &str = ".zip";

/// The console languages of Aurora 0.1 and 0.2, which only load the one the console is set
/// to.
pub(crate) const CONSOLE_LANGUAGES: [&str; 17] = [
    "en-US", "ja-JP", "de-DE", "fr-FR", "es-ES", "it-IT", "ko-KR", "zh-CHT", "pt-BR", "en-EN",
    "pl-PL", "ru-RU", "sv-SE", "tr-TR", "nb-NO", "nl-NL", "zh-CHS",
];

/// How many main texts each version has, which tells which one a file without a version is
/// for.
pub(crate) const MAIN_TEXTS: [(&str, usize); 7] = [
    ("0.1", 228),
    ("0.2", 267),
    ("0.3", 378),
    ("0.4", 433),
    ("0.5", 487),
    ("0.6", 547),
    ("0.7", 637),
];

/// Whether packs for this version store their main texts without names.
pub fn has_nameless_main(version: &str) -> bool {
    is_before(version, FIRST_NAMED_VERSION)
}

/// Whether Aurora takes the values of a text by their position, so that placeholders are
/// stored without numbers.
pub(crate) fn has_positional_values(version: &str) -> bool {
    is_before(version, FIRST_NUMBERED_VERSION)
}

/// Whether a language of this version is the main table on its own, with no pack around it.
pub fn is_loose_table(version: &str) -> bool {
    is_before(version, FIRST_PACKED_VERSION)
}

/// How the file that `pack::build` makes for this version ends.
pub fn file_extension(version: &str) -> &'static str {
    if is_loose_table(version) {
        return LOOSE_EXTENSION;
    }
    PACK_EXTENSION
}

/// What the version text of a translation for `version` has to be.
pub(crate) fn version_text(version: &str) -> &str {
    let (name, text) = VERSION_WRITTEN_OTHERWISE;
    if version == name {
        return text;
    }
    version
}

/// The version that a version text stands for.
pub(crate) fn version_of_text(found: &str) -> &str {
    let (name, text) = VERSION_WRITTEN_OTHERWISE;
    if found == text {
        return name;
    }
    found
}

/// A version as numbers, so that 0.10 comes after 0.9.
pub(crate) fn numbers(version: &str) -> Vec<u32> {
    version
        .split(VERSION_SEPARATOR)
        .map(|part| part.parse().unwrap_or(0))
        .collect()
}

fn is_before(version: &str, first: (u32, u32)) -> bool {
    let Some((major, minor)) = version.split_once(VERSION_SEPARATOR) else {
        return false;
    };
    match (major.parse(), minor.parse()) {
        (Ok(major), Ok(minor)) => (major, minor) < first,
        _ => false,
    }
}
