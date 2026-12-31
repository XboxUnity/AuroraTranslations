//! Reads what can be read of a damaged `strings.xml`, or of the XML of the old translation
//! tool: every entry on its own, so that damage in one does not take the others with it.

use quick_xml::escape::resolve_predefined_entity;

use crate::xml::{self, is_storable, with_crlf};
use crate::{Result, Strings};

const UTF16_LE: &[u8] = b"\xff\xfe";
const UTF16_BE: &[u8] = b"\xfe\xff";
const ENTRY_START: &str = "<data";
const ENTRY_END: &str = "</data>";
const VALUE_START: &str = "<value";
const VALUE_END: &str = "</value>";
const NAME_START: &str = "name=";
/// The longest entity, such as `&#x10ffff;`, without its `&`.
const MAX_ENTITY: usize = 10;

/// The texts, and what was skipped or repaired. Only a file without a single text is refused.
pub(crate) fn read(file: &str, data: &[u8]) -> Result<(Strings, Vec<String>)> {
    let mut notes = Vec::new();
    let text = decode(file, data, &mut notes);
    let strict = xml::read(file, text.as_bytes());
    let error = match strict {
        Ok(strings) => return Ok((strings, notes)),
        Err(error) => error,
    };

    let mut strings = Strings::new();
    let mut from = 0;
    while let Some(start) = next_entry(&text, from) {
        let after = start + ENTRY_START.len();
        let next = next_entry(&text, after).unwrap_or(text.len());
        let end = match text[after..next].find(ENTRY_END) {
            Some(found) => after + found + ENTRY_END.len(),
            None => next,
        };
        from = end;
        let line = text[..start].matches('\n').count() + 1;
        read_entry(file, line, &text[start..end], &mut strings, &mut notes);
    }
    if strings.is_empty() {
        return Err(error);
    }
    notes.insert(
        0,
        format!("{error}. The rest of the file was read text by text."),
    );
    Ok((strings, notes))
}

/// The file as text, whatever it was saved as.
fn decode(file: &str, data: &[u8], notes: &mut Vec<String>) -> String {
    let utf16 = |rest: &[u8], unit: fn([u8; 2]) -> u16| {
        let (pairs, _) = rest.as_chunks::<2>();
        let units: Vec<u16> = pairs.iter().map(|&pair| unit(pair)).collect();
        String::from_utf16_lossy(&units)
    };
    if let Some(rest) = data.strip_prefix(UTF16_LE) {
        return utf16(rest, u16::from_le_bytes);
    }
    if let Some(rest) = data.strip_prefix(UTF16_BE) {
        return utf16(rest, u16::from_be_bytes);
    }
    let text = String::from_utf8_lossy(data);
    if std::str::from_utf8(data).is_err() {
        notes.push(format!(
            "{file}: some characters are not saved as UTF-8 and could not be read, they are shown as \u{fffd}. Look for them and type them again."
        ));
    }
    text.strip_prefix('\u{feff}').unwrap_or(&text).to_string()
}

/// Where the next `<data` tag starts, from `from` on.
fn next_entry(text: &str, from: usize) -> Option<usize> {
    let mut from = from;
    while let Some(found) = text[from..].find(ENTRY_START) {
        let start = from + found;
        from = start + ENTRY_START.len();
        if text[from..].starts_with(|next: char| next.is_whitespace() || next == '>') {
            return Some(start);
        }
    }
    None
}

fn read_entry(
    file: &str,
    line: usize,
    entry: &str,
    strings: &mut Strings,
    notes: &mut Vec<String>,
) {
    let whole = format!("<root>{entry}</root>");
    let (name, value) = match xml::read(file, whole.as_bytes()) {
        Ok(mut read) => match read.pop() {
            Some(found) => found,
            None => return,
        },
        Err(_) => {
            let Some(name) = entry_name(entry) else {
                notes.push(format!(
                    "{file}: line {line}: a text without a readable name was skipped."
                ));
                return;
            };
            let Some(value) = entry_value(entry) else {
                notes.push(format!(
                    "{file}: line {line}: the text \"{name}\" is cut off or damaged and was skipped."
                ));
                return;
            };
            notes.push(format!(
                "{file}: line {line}: the text \"{name}\" is not written correctly, so check that it is complete."
            ));
            (name, value)
        }
    };
    if strings.contains_key(&name) {
        notes.push(format!(
            "{file}: line {line}: the text \"{name}\" is there twice, the first one is used."
        ));
        return;
    }
    strings.insert(name, value);
}

fn entry_name(entry: &str) -> Option<String> {
    let tag = &entry[..entry.find('>')?];
    let after = &tag[tag.find(NAME_START)? + NAME_START.len()..];
    let quote = after
        .chars()
        .next()
        .filter(|&first| first == '"' || first == '\'')?;
    let inner = &after[quote.len_utf8()..];
    let name = unescape(&inner[..inner.find(quote)?]);
    (!name.is_empty()).then_some(name)
}

/// What stands between the value tags, with what cannot be an entity kept as it is written.
fn entry_value(entry: &str) -> Option<String> {
    let after = &entry[entry.find(VALUE_START)? + VALUE_START.len()..];
    let tag_end = after.find('>')?;
    if after[..tag_end].ends_with('/') {
        return Some(String::new());
    }
    let inner = &after[tag_end + 1..];
    let value = &inner[..inner.find(VALUE_END)?];
    Some(with_crlf(&unescape(value)))
}

/// The entities replaced by their characters. Anything else stays, also a lone `&` or `<`.
fn unescape(text: &str) -> String {
    let mut out = String::new();
    let mut rest = text;
    while let Some(start) = rest.find('&') {
        out.push_str(&rest[..start]);
        rest = &rest[start + 1..];
        let found = rest
            .find(';')
            .filter(|&end| end <= MAX_ENTITY)
            .and_then(|end| Some((end, entity(&rest[..end])?)));
        match found {
            Some((end, character)) => {
                out.push(character);
                rest = &rest[end + 1..];
            }
            None => out.push('&'),
        }
    }
    out.push_str(rest);
    out.retain(is_storable);
    out
}

fn entity(name: &str) -> Option<char> {
    if let Some(number) = name.strip_prefix("#x") {
        return u32::from_str_radix(number, 16)
            .ok()
            .and_then(char::from_u32);
    }
    if let Some(number) = name.strip_prefix('#') {
        return number.parse().ok().and_then(char::from_u32);
    }
    resolve_predefined_entity(name)?.chars().next()
}
