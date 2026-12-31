//! Makes the translation of what a file holds, once its version is known.

use serde_json::Value;

use super::details_fields;
use super::found_file::FoundFile;
use super::item_kind::ItemKind;
use super::opened::Opened;
use super::raw_contents::RawContents;
use crate::pack::{
    english_main_names, in_english_order, in_typed_form, language_name, plain, typed_value,
};
use crate::version_rules::{CONSOLE_LANGUAGES, is_loose_table};
use crate::xml::with_crlf;
use crate::{
    Details, Error, MAIN_SECTION, Result, Source, Strings, VERSION_TEXT, equivalent, shape,
};

const CODE_TEXT: &str = "DynamicStrings.IDS_LOCALE_ID";
const NAME_TEXT: &str = "DynamicStrings.IDS_LOCALE_TEXT";
const CREDIT_TEXT: &str = "DynamicStrings.IDS_LOCALE_TRANSLATIONBY";
const ENGLISH_CODE: &str = "en-US";
const ENGLISH_NAME: &str = "English";
/// The fewest and the most letters of each part of a language code.
const CODE_PART: std::ops::RangeInclusive<usize> = 2..=4;
/// Between the words "Translated by" and the name, also as Chinese writes it.
const BEFORE_NAME: [char; 2] = [':', '\u{ff1a}'];

pub(super) fn finish(
    item: &FoundFile,
    read: RawContents,
    version: &str,
    english: Option<&Strings>,
    mut notes: Vec<String>,
) -> Result<Opened> {
    let file = &item.name;
    let is_hebrew_turned = read.is_drawn
        && read
            .fields
            .get(details_fields::HEBREW_TURNED)
            .and_then(Value::as_bool)
            .unwrap_or(false);
    let text = |key: &str| {
        read.fields
            .get(key)
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string()
    };

    let mut entries = read.named.clone();
    if !read.nameless.is_empty() {
        let names = english_main_names(version, english, read.declared)?;
        entries.extend(
            names
                .into_iter()
                .zip(read.nameless.iter().cloned())
                .map(|(name, value)| (format!("{MAIN_SECTION}.{name}"), value)),
        );
    }
    let mut strings = Strings::new();
    for (name, value) in entries {
        if strings.contains_key(&name) {
            notes.push(format!(
                "{file}: the text \"{name}\" is there twice, the first one is used."
            ));
            continue;
        }
        let value = if read.is_drawn {
            typed_value(&name, value, english, is_hebrew_turned)
        } else {
            in_typed_form(&name, value, english)
        };
        strings.insert(name, with_crlf(&value));
    }
    if strings.is_empty() {
        return Err(Error::NotOpenable { file: file.clone() });
    }
    let of_texts = |name: &str| {
        strings
            .get(name)
            .map(|value| value.trim().to_string())
            .unwrap_or_default()
    };

    let mut code = text(details_fields::CODE);
    if code.trim().is_empty() {
        let found = of_texts(CODE_TEXT);
        // English here means that nobody changed the text.
        if is_code(&found) && !found.eq_ignore_ascii_case(ENGLISH_CODE) {
            code = found;
        }
    }
    // Aurora 0.1 and 0.2 go by the code in the file's name.
    if code.trim().is_empty()
        && item.kind == ItemKind::Table
        && let Some(found) = code_in_name(file)
    {
        code = found;
    }
    if is_loose_table(version)
        && !code.is_empty()
        && !is_console_code(&code)
        && let Some(known) = CONSOLE_LANGUAGES
            .into_iter()
            .find(|known| equivalent::same_language(known, &code))
    {
        notes.push(format!(
            "{file}: Aurora {version} does not know the language code {code}, so it was changed to {known}, which means the same."
        ));
        code = known.to_string();
    }
    let mut display_name = shape::undraw(&text(details_fields::DISPLAY_NAME), is_hebrew_turned);
    if display_name.trim().is_empty() {
        let found = of_texts(NAME_TEXT);
        if found != ENGLISH_NAME {
            display_name = found;
        }
    }
    let mut shown = text(details_fields::TRANSLATOR);
    let mut translator = text(details_fields::PLAIN_TRANSLATOR);
    if shown.trim().is_empty() {
        shown.clone_from(&translator);
    }
    if shown.trim().is_empty() {
        let line = of_texts(CREDIT_TEXT);
        let name = line.rsplit(BEFORE_NAME).next().unwrap_or_default().trim();
        if !name.is_empty() {
            shown = name.to_string();
            notes.push(format!(
                "{file}: the translator was read from the text \"{line}\", so check the name."
            ));
        }
    }
    if translator.trim().is_empty() {
        translator = plain(&shown);
    }
    let mut language = text(details_fields::LANGUAGE);
    if language.trim().is_empty() {
        language = language_name(&code);
    }
    let same_as_english = read
        .fields
        .get(details_fields::SAME_AS_ENGLISH)
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|name| name.as_str().map(str::to_string))
        .collect();
    let source_address = text(details_fields::SOURCE);

    let details = Details {
        language,
        display_name,
        code,
        credit: (!shown.is_empty() && translator != shown).then_some(shown),
        translator,
        version: version.to_string(),
        source: (!source_address.is_empty()).then_some(source_address),
        same_as_english,
    };
    // A wrong version text would only come back as a problem that the build solves.
    if let Some(value) = strings.get(VERSION_TEXT)
        && value != crate::version_rules::version_text(version)
    {
        notes.push(format!(
            "{file}: its version text says \"{value}\" and it is opened for Aurora {version}."
        ));
    }
    Ok(Opened {
        source: Source {
            details,
            strings: in_english_order(strings, english),
            flag: read.flag,
        },
        notes,
    })
}

/// The code of `AuroraLang[SV-SE].xus`, written as Aurora writes it.
fn code_in_name(name: &str) -> Option<String> {
    let (_, after) = name.rsplit_once('[')?;
    let (code, _) = after.split_once(']')?;
    CONSOLE_LANGUAGES
        .into_iter()
        .find(|known| known.eq_ignore_ascii_case(code))
        .map(str::to_string)
}

/// Whether a text looks like a language code such as `sv-SE` or `ar`.
fn is_code(text: &str) -> bool {
    let is_part = |part: &str| {
        CODE_PART.contains(&part.len()) && part.bytes().all(|b| b.is_ascii_alphabetic())
    };
    text.split('-').count() <= 2 && text.split('-').all(is_part)
}

fn is_console_code(code: &str) -> bool {
    CONSOLE_LANGUAGES
        .iter()
        .any(|known| known.eq_ignore_ascii_case(code))
}
