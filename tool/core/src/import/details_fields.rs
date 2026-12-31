//! The fields that a file gives about its translation, under the names of `language.dat`.

use serde_json::{Map, Value};

use crate::details_salvage;

pub(super) const DISPLAY_NAME: &str = "displayname";
pub(super) const CODE: &str = "languagecode";
pub(super) const TRANSLATOR: &str = "translator";
pub(super) const PLAIN_TRANSLATOR: &str = "plaintranslator";
pub(super) const VERSION: &str = "version";
pub(super) const HEBREW_TURNED: &str = "hebrewindisplayorder";
pub(super) const LANGUAGE: &str = "language";
pub(super) const CREDIT: &str = "credit";
pub(super) const SOURCE: &str = "source";
pub(super) const SAME_AS_ENGLISH: &str = "sameAsEnglish";

const PACK_KEYS: [&str; 6] = [
    DISPLAY_NAME,
    CODE,
    TRANSLATOR,
    PLAIN_TRANSLATOR,
    VERSION,
    HEBREW_TURNED,
];
/// The names in `details.json`, each with its name in `language.dat` or here.
const SOURCE_KEYS: [(&str, &str); 8] = [
    ("language", LANGUAGE),
    ("displayName", DISPLAY_NAME),
    ("code", CODE),
    ("translator", PLAIN_TRANSLATOR),
    ("credit", CREDIT),
    ("version", VERSION),
    ("source", SOURCE),
    (SAME_AS_ENGLISH, SAME_AS_ENGLISH),
];
/// The fields that every `language.dat` needs.
const NEEDED: [&str; 4] = [DISPLAY_NAME, CODE, TRANSLATOR, VERSION];

/// The fields of the `language.dat` of a pack, or of the one beside it for those that the
/// pack's own lacks.
pub(super) fn of_pack(
    file: &str,
    own: Option<&[u8]>,
    beside: Option<&[u8]>,
    notes: &mut Vec<String>,
) -> Map<String, Value> {
    let mut fields = Map::new();
    let mut is_damaged = false;
    for data in [own, beside].into_iter().flatten() {
        let (found, is_whole) = details_salvage::fields(data, &PACK_KEYS);
        is_damaged |= !is_whole;
        for (key, value) in found {
            fields.entry(key).or_insert(value);
        }
    }
    let missing: Vec<&str> = NEEDED
        .into_iter()
        .filter(|key| fields.get(*key).and_then(Value::as_str).is_none())
        .collect();
    if own.is_none() && beside.is_none() {
        notes.push(format!(
            "{file}: it has no language.dat, so what it would say is taken from the texts, fill in the rest."
        ));
    } else if is_damaged {
        notes.push(format!(
            "{file}: language.dat is damaged, so check the language, the name and the translator."
        ));
    } else if !missing.is_empty() {
        notes.push(format!(
            "{file}: language.dat lacks {}, so it is taken from the texts where they give it.",
            missing.join(", ")
        ));
    }
    fields
}

/// The fields of a `details.json`.
pub(super) fn of_source(file: &str, data: &[u8], notes: &mut Vec<String>) -> Map<String, Value> {
    let keys = SOURCE_KEYS.map(|(key, _)| key);
    let (mut found, is_whole) = details_salvage::fields(data, &keys);
    if !is_whole {
        notes.push(format!(
            "{file}: details.json is damaged, so check the language, the name and the translator."
        ));
    }
    let mut fields = Map::new();
    for (key, renamed) in SOURCE_KEYS {
        if let Some(value) = found.remove(key) {
            fields.insert(renamed.to_string(), value);
        }
    }
    // The name Aurora shows.
    if let Some(shown) = fields.get(CREDIT).or(fields.get(PLAIN_TRANSLATOR)) {
        fields.insert(TRANSLATOR.to_string(), shown.clone());
    }
    fields
}
