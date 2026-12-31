//! `strings.xml`, the format translators edit.

use quick_xml::Reader;
use quick_xml::escape::resolve_predefined_entity;
use quick_xml::events::{BytesStart, Event};

use crate::{Error, Result, Strings};

const DATA_TAG: &str = "data";
const VALUE_TAG: &str = "value";
const NAME_ATTRIBUTE: &str = "name";
/// The one tag besides `<value>` that may hold words inside `<data>`.
const COMMENT_TAG: &str = "comment";
/// Said instead of the XML parser's own wording, which translators cannot use.
const BROKEN_XML: &str =
    "this is not valid XML, look for a missing or extra \"<\", \">\", \"&\" or quote mark";
/// Shown in place of a character that XML has no way to store.
const UNSTORABLE_REPLACEMENT: char = '\u{fffd}';

/// Reads the texts. Line breaks become `\r\n`, as Aurora's own tools do.
pub fn read(file: &str, data: &[u8]) -> Result<Strings> {
    let text = std::str::from_utf8(data).map_err(|error| {
        bad(
            file,
            data,
            error.valid_up_to(),
            "it is not saved as UTF-8 text, so save the file as UTF-8",
        )
    })?;
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    let mut reader = Reader::from_str(text);
    reader.config_mut().expand_empty_elements = true;

    let mut strings = Strings::new();
    let mut depth = 0_usize;
    let mut has_root = false;
    // The `<data>` being read: its name, how deep it is and its value so far.
    let mut current: Option<(String, usize, Option<String>)> = None;
    let mut in_value = false;
    let mut in_comment = false;
    // The tag inside `<data>` that was opened last.
    let mut child_tag = String::new();

    loop {
        let event = reader.read_event().map_err(|_| {
            let error_position = reader.error_position() as usize;
            bad(file, text.as_bytes(), error_position, BROKEN_XML)
        })?;
        let position = reader.buffer_position() as usize;
        let fail = |reason: &str| bad(file, text.as_bytes(), position, reason);

        let characters = match event {
            Event::Start(element) => {
                let (tag, name) = read_element(&element).map_err(|reason| fail(&reason))?;
                if in_value {
                    return Err(fail(&format!(
                        "there is a tag <{tag}> inside a text, write &lt; if you mean the sign \"<\""
                    )));
                }
                if depth == 0 && has_root {
                    return Err(fail(
                        "there is something after the end of the file's outer tag",
                    ));
                }
                has_root = true;
                if current
                    .as_ref()
                    .is_some_and(|(_, data_depth, _)| depth == *data_depth + 1)
                {
                    in_comment = tag.eq_ignore_ascii_case(COMMENT_TAG);
                    child_tag.clone_from(&tag);
                }
                match &mut current {
                    None if tag.eq_ignore_ascii_case(DATA_TAG) => {
                        let Some(name) = name.filter(|name| !name.is_empty()) else {
                            return Err(fail("a <data> tag has no name, so give it one"));
                        };
                        current = Some((name, depth, None));
                    }
                    Some((name, data_depth, value))
                        if depth == *data_depth + 1 && tag.eq_ignore_ascii_case(VALUE_TAG) =>
                    {
                        if value.is_some() {
                            return Err(fail(&format!(
                                "the text \"{name}\" has two <value> tags, so keep only one"
                            )));
                        }
                        *value = Some(String::new());
                        in_value = true;
                    }
                    _ => {}
                }
                depth += 1;
                continue;
            }
            Event::End(_) => {
                depth -= 1;
                if current
                    .as_ref()
                    .is_some_and(|(_, data_depth, _)| depth == *data_depth + 1)
                {
                    in_comment = false;
                    child_tag.clear();
                }
                // A value holds no tags, so the first end tag inside one closes it.
                if in_value {
                    in_value = false;
                } else if let Some((name, _, value)) =
                    current.take_if(|(_, data_depth, _)| *data_depth == depth)
                {
                    let value = value.unwrap_or_default();
                    if !name.chars().chain(value.chars()).all(is_storable) {
                        return Err(fail(&format!(
                            "the text \"{name}\" has an invisible control character, so remove it"
                        )));
                    }
                    if strings.contains_key(&name) {
                        return Err(Error::DuplicateText {
                            file: file.to_string(),
                            name,
                        });
                    }
                    strings.insert(name, with_crlf(&value));
                }
                continue;
            }
            Event::Text(characters) => characters
                .decode()
                .map_err(|_| fail(BROKEN_XML))?
                .into_owned(),
            Event::CData(characters) => characters
                .decode()
                .map_err(|_| fail(BROKEN_XML))?
                .into_owned(),
            Event::GeneralRef(reference) => {
                let character = reference.resolve_char_ref().map_err(|_| fail(BROKEN_XML))?;
                match character {
                    Some(character) => character.to_string(),
                    None => {
                        let entity = reference.decode().map_err(|_| fail(BROKEN_XML))?;
                        let Some(resolved) = resolve_predefined_entity(&entity) else {
                            return Err(fail(&format!(
                                "\"&{entity};\" is not known, write &amp; if you mean the sign \"&\""
                            )));
                        };
                        resolved.to_string()
                    }
                }
            }
            Event::Eof => {
                if depth > 0 {
                    return Err(fail(
                        "the file ends too early, some closing tags are missing",
                    ));
                }
                break;
            }
            Event::Empty(_)
            | Event::Comment(_)
            | Event::Decl(_)
            | Event::PI(_)
            | Event::DocType(_) => continue,
        };

        match &mut current {
            Some((_, _, Some(value))) if in_value => value.push_str(&characters),
            _ if in_comment || characters.trim().is_empty() => {}
            Some((name, _, _)) => {
                let place = if child_tag.is_empty() {
                    "outside its <value> tags".to_string()
                } else {
                    format!("inside <{child_tag}>")
                };
                return Err(fail(&format!(
                    "the text \"{name}\" has words {place}, which would be lost, so put them inside <value>"
                )));
            }
            None if depth == 0 => {
                return Err(fail(
                    "there is text outside the file's outer tag, so move or remove it",
                ));
            }
            None => {}
        }
    }

    if strings.is_empty() {
        return Err(Error::BadXml {
            file: file.to_string(),
            reason: "there are no texts in it".to_string(),
        });
    }
    Ok(strings)
}

/// Writes the texts in the order given, with `\n` line endings.
pub fn write(strings: &Strings) -> String {
    let mut out = String::from("<root>\n");
    for (name, value) in strings {
        out.push_str("<data name=\"");
        for character in name.chars() {
            match character {
                // Kept as codes so that an XML reader does not turn them into spaces.
                '\t' => out.push_str("&#9;"),
                '\n' => out.push_str("&#10;"),
                '\r' => out.push_str("&#13;"),
                '"' => out.push_str("&quot;"),
                other => push_escaped(&mut out, other),
            }
        }
        out.push_str("\"><value>");
        for character in value.replace("\r\n", "\n").replace('\r', "\n").chars() {
            push_escaped(&mut out, character);
        }
        out.push_str("</value></data>\n");
    }
    out.push_str("</root>\n");
    out
}

fn push_escaped(out: &mut String, character: char) {
    match character {
        '&' => out.push_str("&amp;"),
        '<' => out.push_str("&lt;"),
        '>' => out.push_str("&gt;"),
        other if is_storable(other) => out.push(other),
        _ => out.push(UNSTORABLE_REPLACEMENT),
    }
}

/// Whether XML 1.0 can hold the character.
pub(crate) fn is_storable(character: char) -> bool {
    matches!(character, '\t' | '\n' | '\r' | ' '..='\u{fffd}' | '\u{10000}'..)
}

pub(crate) fn with_crlf(value: &str) -> String {
    value
        .replace("\r\n", "\n")
        .replace('\r', "\n")
        .replace('\n', "\r\n")
}

/// The tag's name and its `name` attribute, in any letter case.
fn read_element(element: &BytesStart) -> std::result::Result<(String, Option<String>), String> {
    let tag = String::from_utf8_lossy(element.name().as_ref()).into_owned();
    let starts_well =
        tag.starts_with(|first: char| first.is_alphabetic() || first == '_' || first == ':');
    if !starts_well || tag.contains('<') {
        return Err("there is a \"<\" that does not start a tag, write &lt; instead".to_string());
    }
    let mut name = None;
    for attribute in element.attributes() {
        let attribute = attribute.map_err(|_| BROKEN_XML.to_string())?;
        let value = attribute
            .unescape_value()
            .map_err(|_| BROKEN_XML.to_string())?;
        if attribute
            .key
            .as_ref()
            .eq_ignore_ascii_case(NAME_ATTRIBUTE.as_bytes())
        {
            name = Some(value.into_owned());
        }
    }
    Ok((tag, name))
}

fn bad(file: &str, data: &[u8], position: usize, reason: &str) -> Error {
    let before = &data[..position.min(data.len())];
    let line = before.iter().filter(|&&byte| byte == b'\n').count() + 1;
    Error::BadXml {
        file: file.to_string(),
        reason: format!("line {line}: {reason}"),
    }
}
