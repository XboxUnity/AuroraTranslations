//! A translation as text that can be pasted into a GitHub issue, and back.
//!
//! The block is a start line, base64 and an end line. The base64 holds the
//! SHA-256 of the rest, then the rest: zlib-compressed JSON. What is read comes
//! from strangers, so every size is limited before the work that depends on it.

use std::collections::HashSet;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use miniz_oxide::deflate::compress_to_vec_zlib;
use miniz_oxide::inflate::{TINFLStatus, decompress_to_vec_zlib_with_limit};
use serde::de::DeserializeOwned;
use sha2::{Digest, Sha256};

use crate::limited_list::LimitedList;
use crate::shared_outline::SharedOutline;
use crate::shared_payload::SharedPayload;
use crate::shared_text::SharedText;
use crate::version_rules::file_extension;
use crate::xml::{is_storable, with_crlf};
use crate::{Details, Error, Result, SharedHeader, Source, Strings, check, is_version};

const FORMAT: u32 = 1;
const BEGIN_LINE_START: &str = "-----BEGIN AURORA TRANSLATION ";
const END_LINE: &str = "-----END AURORA TRANSLATION-----";
const LINE_END: &str = "-----";
/// The markers as they look once [`without_layout`] has removed the spaces.
const BEGIN_MARKER: &str = "-----BEGINAURORATRANSLATION";
const END_MARKER: &str = "-----ENDAURORATRANSLATION-----";
const LINE_LENGTH: usize = 76;
const CHECKSUM_LENGTH: usize = 32;
/// The highest there is, since a smaller text is easier to paste.
const COMPRESSION_LEVEL: u8 = 10;

const KIB: usize = 1024;
const MIB: usize = 1024 * KIB;
const MAX_SHARED_TEXT: usize = 256 * KIB;
pub(crate) const MAX_UNPACKED: usize = 4 * MIB;
pub(crate) const MAX_FLAG: usize = 64 * KIB;
/// One for every English text, of which there are a few thousand.
pub(crate) const MAX_TEXTS: usize = 10_000;
pub(crate) const MAX_EXTRA_TEXTS: usize = 1000;
pub(crate) const MAX_TEXT: usize = 64 * KIB;
/// The most characters of a stranger's words that a message repeats.
const MAX_SHOWN: usize = 200;
/// Shown in place of a pasted character that could disturb a message.
const HIDDEN_CHARACTER: char = '?';
/// Characters besides the control characters that could disturb a message: the
/// line and paragraph separators, and the mark that starts code in an issue.
const DISTURBING: [char; 3] = ['\u{2028}', '\u{2029}', '`'];

/// The translation as text. `english` is the file for its version, `folder` its folder name.
pub fn write(source: &Source, english: &Strings, folder: &str) -> Result<String> {
    check_folder(folder, &source.details.version)?;
    check_version(&source.details.version)?;
    check_flag_size(source.flag.len())?;

    if english.len() > MAX_TEXTS {
        return Err(too_many_texts());
    }
    let strings: Strings = source
        .strings
        .iter()
        .map(|(name, text)| (name.clone(), with_crlf(text)))
        .collect();
    check_strings(&strings, english)?;
    check_details_size(&source.details)?;

    let texts = english
        .iter()
        .map(|(name, original)| match strings.get(name) {
            None => SharedText::Missing,
            Some(text) if *text == with_crlf(original) => SharedText::Same,
            Some(text) => SharedText::Changed(text.clone()),
        })
        .collect();
    let extra: Vec<_> = strings
        .into_iter()
        .filter(|(name, _)| !english.contains_key(name))
        .map(|(name, text)| (SharedText::Changed(name), SharedText::Changed(text)))
        .collect();
    if extra.len() > MAX_EXTRA_TEXTS {
        return Err(too_many_extra_texts());
    }
    let payload = SharedPayload {
        folder: folder.to_string(),
        details: source.details.clone(),
        flag: STANDARD.encode(&source.flag),
        english: fingerprint(english),
        texts: LimitedList {
            items: texts,
            is_cut: false,
        },
        extra: LimitedList {
            items: extra,
            is_cut: false,
        },
    };

    let json = serde_json::to_vec(&payload).map_err(|error| unreadable(&error.to_string()))?;
    if json.len() > MAX_UNPACKED {
        return Err(unpacked_too_big());
    }
    let compressed = compress_to_vec_zlib(&json, COMPRESSION_LEVEL);
    let mut bytes = Sha256::digest(&compressed).to_vec();
    bytes.extend_from_slice(&compressed);

    let mut out = format!("{BEGIN_LINE_START}{FORMAT}{LINE_END}\n");
    for (index, character) in STANDARD.encode(bytes).chars().enumerate() {
        if index > 0 && index % LINE_LENGTH == 0 {
            out.push('\n');
        }
        out.push(character);
    }
    out.push('\n');
    out.push_str(END_LINE);
    out.push('\n');
    check_text_size(&out)?;
    Ok(out)
}

/// The folder name and version, read first to know which English file to load.
pub fn header(text: &str) -> Result<SharedHeader> {
    let outline: SharedOutline = parse(&unpack(text)?)?;
    check_folder(&outline.folder, &outline.details.version)?;
    check_version(&outline.details.version)?;
    Ok(SharedHeader {
        folder: outline.folder,
        version: outline.details.version,
    })
}

/// Reads it back. The texts come in the order of the English file, then the others.
pub fn read(text: &str, english: &Strings) -> Result<Source> {
    let payload: SharedPayload = parse(&unpack(text)?)?;
    check_folder(&payload.folder, &payload.details.version)?;
    check_version(&payload.details.version)?;
    if payload.english != fingerprint(english) {
        return Err(Error::OtherEnglish);
    }
    if payload.texts.is_cut {
        return Err(too_many_texts());
    }
    if payload.extra.is_cut {
        return Err(too_many_extra_texts());
    }
    if payload.texts.items.len() != english.len() {
        return Err(unreadable("the number of texts is wrong"));
    }
    // The length of the base64 is checked first, so that a huge one is never decoded.
    if payload.flag.len() > MAX_FLAG.div_ceil(3) * 4 {
        return Err(flag_too_big());
    }
    let flag = STANDARD
        .decode(&payload.flag)
        .map_err(|_| unreadable("the flag picture is damaged"))?;
    check_flag_size(flag.len())?;
    check_details_size(&payload.details)?;

    let mut strings = Strings::new();
    for ((name, original), text) in english.iter().zip(payload.texts.items) {
        let translation = match text {
            SharedText::Same => original.clone(),
            SharedText::Missing => continue,
            SharedText::Changed(translation) => translation,
            SharedText::TooLong => return Err(text_too_long(name)),
        };
        strings.insert(name.clone(), with_crlf(&translation));
    }
    for (name, translation) in payload.extra.items {
        let name = match name {
            SharedText::Changed(name) => name,
            SharedText::TooLong => {
                return Err(longer_than_a_text("the name of a text".to_string()));
            }
            SharedText::Same | SharedText::Missing => {
                return Err(unreadable("a text has no name"));
            }
        };
        let translation = match translation {
            SharedText::Changed(translation) => translation,
            SharedText::TooLong => return Err(text_too_long(&name)),
            SharedText::Same | SharedText::Missing => {
                return Err(unreadable("a text is missing"));
            }
        };
        if english.contains_key(&name)
            || strings
                .insert(name.clone(), with_crlf(&translation))
                .is_some()
        {
            return Err(bad_text(&name, "it is there twice"));
        }
    }
    check_strings(&strings, english)?;

    Ok(Source {
        details: payload.details,
        strings,
        flag,
    })
}

/// Finds the block and unpacks it.
fn unpack(text: &str) -> Result<Vec<u8>> {
    check_text_size(text)?;
    let text = without_layout(text);
    let encoded = find_block(&text)?;
    let bytes = STANDARD.decode(encoded).map_err(|_| Error::SharedDamaged)?;
    let Some((checksum, compressed)) = bytes.split_at_checked(CHECKSUM_LENGTH) else {
        return Err(Error::SharedDamaged);
    };
    if checksum != Sha256::digest(compressed).as_slice() {
        return Err(Error::SharedDamaged);
    }
    decompress_to_vec_zlib_with_limit(compressed, MAX_UNPACKED).map_err(|error| {
        if error.status == TINFLStatus::HasMoreOutput {
            unpacked_too_big()
        } else {
            unreadable("it cannot be unpacked")
        }
    })
}

/// The parser's own wording is left out, since translators cannot use it.
fn parse<T: DeserializeOwned>(json: &[u8]) -> Result<T> {
    serde_json::from_slice(json)
        .map_err(|_| unreadable("what is inside it is not laid out as a translation"))
}

/// Drops what an editor or a web page may add or remove: spaces, line breaks
/// and the `>` of a quote. Neither base64 nor the markers need any of them.
fn without_layout(text: &str) -> String {
    text.chars()
        .filter(|&character| !character.is_whitespace() && character != '>')
        .collect()
}

/// The base64 between the only start line and its end line.
fn find_block(text: &str) -> Result<&str> {
    let mut blocks = text.match_indices(BEGIN_MARKER).filter_map(|(start, _)| {
        let rest = &text[start + BEGIN_MARKER.len()..];
        let digits = rest
            .find(|character: char| !character.is_ascii_digit())
            .unwrap_or(rest.len());
        let (number, rest) = rest.split_at(digits);
        let body = rest.strip_prefix(LINE_END)?;
        (!number.is_empty()).then_some((number, body))
    });
    let Some((number, body)) = blocks.next() else {
        return Err(Error::NoSharedBlock);
    };
    if blocks.next().is_some() {
        return Err(Error::TwoSharedBlocks);
    }
    // A number too long to hold is also a newer one.
    let format = number.parse::<u32>().unwrap_or(u32::MAX);
    if format > FORMAT {
        return Err(Error::NewerSharedFormat);
    }
    if format < FORMAT {
        return Err(Error::SharedDamaged);
    }
    let Some(end) = body.find(END_MARKER) else {
        return Err(Error::SharedCutOff);
    };
    Ok(&body[..end])
}

/// Tells English files apart. Every name and text goes in with its length, so
/// that no two files give the same input.
fn fingerprint(english: &Strings) -> String {
    let mut hash = Sha256::new();
    for part in english.iter().flat_map(|(name, text)| [name, text]) {
        hash.update((part.len() as u64).to_le_bytes());
        hash.update(part.as_bytes());
    }
    STANDARD.encode(hash.finalize())
}

/// The same rule as for a folder in the repository.
fn check_folder(folder: &str, version: &str) -> Result<()> {
    let refuse = |reason: String| Err(Error::UnsafeFolder { reason });
    // Checked first, since the messages below repeat the name.
    if folder.len() > MAX_SHOWN {
        return refuse("It is far too long, so shorten the folder name.".to_string());
    }
    let mut problems = Vec::new();
    check::check_folder(&mut problems, folder, file_extension(version));
    if let Some(problem) = problems.into_iter().next() {
        return refuse(cleaned(&problem.message));
    }
    Ok(())
}

fn check_version(version: &str) -> Result<()> {
    if !is_version(version) {
        return Err(Error::UnsafeVersion);
    }
    Ok(())
}

/// Refuses what `strings.xml` could not hold or a pack could not tell apart.
fn check_strings(strings: &Strings, english: &Strings) -> Result<()> {
    if strings.is_empty() {
        return Err(Error::NoSharedTexts);
    }
    let mut names: HashSet<String> = english.keys().map(|name| name.to_lowercase()).collect();
    for (name, text) in strings {
        if name.len() > MAX_TEXT || text.len() > MAX_TEXT {
            return Err(text_too_long(name));
        }
        if name.is_empty() {
            return Err(bad_text(name, "it has no name"));
        }
        if !name.chars().chain(text.chars()).all(is_storable) {
            return Err(bad_text(
                name,
                "it has an invisible control character, so remove it",
            ));
        }
        if !english.contains_key(name) && !names.insert(name.to_lowercase()) {
            return Err(bad_text(
                name,
                "another text has the same name in other capital or small letters",
            ));
        }
    }
    Ok(())
}

fn check_details_size(details: &Details) -> Result<()> {
    let fields = [
        ("language", Some(&details.language)),
        ("display name", Some(&details.display_name)),
        ("language code", Some(&details.code)),
        ("translator", Some(&details.translator)),
        ("credit", details.credit.as_ref()),
        ("source", details.source.as_ref()),
    ];
    for (field, value) in fields {
        if value.is_some_and(|value| value.len() > MAX_TEXT) {
            return Err(longer_than_a_text(format!("the {field} in the details")));
        }
    }
    let marks = &details.same_as_english;
    if marks.len() > MAX_TEXTS {
        return Err(too_many_texts());
    }
    if marks.iter().any(|name| name.len() > MAX_TEXT) {
        return Err(longer_than_a_text(
            "a name in the sameAsEnglish list of the details".to_string(),
        ));
    }
    Ok(())
}

fn bad_text(name: &str, reason: &'static str) -> Error {
    Error::BadSharedText {
        name: shown(name),
        reason,
    }
}

fn text_too_long(name: &str) -> Error {
    longer_than_a_text(format!("the text \"{}\"", shown(name)))
}

fn longer_than_a_text(what: String) -> Error {
    Error::SharedTooBig {
        what,
        limit: format!("{} KB", MAX_TEXT / KIB),
    }
}

fn too_many_texts() -> Error {
    Error::SharedTooBig {
        what: "the number of texts".to_string(),
        limit: MAX_TEXTS.to_string(),
    }
}

fn too_many_extra_texts() -> Error {
    Error::SharedTooBig {
        what: "the number of texts that are not in the English file".to_string(),
        limit: MAX_EXTRA_TEXTS.to_string(),
    }
}

fn check_text_size(text: &str) -> Result<()> {
    if text.len() > MAX_SHARED_TEXT {
        return Err(Error::SharedTooBig {
            what: "the text".to_string(),
            limit: format!("{} KB", MAX_SHARED_TEXT / KIB),
        });
    }
    Ok(())
}

fn check_flag_size(length: usize) -> Result<()> {
    if length > MAX_FLAG {
        return Err(flag_too_big());
    }
    Ok(())
}

fn flag_too_big() -> Error {
    Error::SharedTooBig {
        what: "the flag picture".to_string(),
        limit: format!("{} KB", MAX_FLAG / KIB),
    }
}

fn unpacked_too_big() -> Error {
    Error::SharedTooBig {
        what: "the unpacked translation".to_string(),
        limit: format!("{} MB", MAX_UNPACKED / MIB),
    }
}

fn unreadable(reason: &str) -> Error {
    Error::SharedUnreadable {
        reason: shown(reason),
    }
}

/// A stranger's words, cut to a length that fits a message.
fn shown(text: &str) -> String {
    let cut: String = text.chars().take(MAX_SHOWN).collect();
    cleaned(&cut)
}

/// Without the characters that could break a message apart or format it.
fn cleaned(text: &str) -> String {
    text.chars()
        .map(|character| {
            if character.is_control() || DISTURBING.contains(&character) {
                HIDDEN_CHARACTER
            } else {
                character
            }
        })
        .collect()
}
