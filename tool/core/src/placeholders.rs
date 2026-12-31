//! Finds the places in a text where Aurora fills in a value.

use std::ops::Range;

use crate::format_check::{number_of, takes_width};
use crate::value_kind::ValueKind;

/// The length forms of Microsoft's printf that hold digits.
const SIZED_LENGTHS: [&str; 2] = ["I64", "I32"];

/// Where the printf placeholders of a text are, such as `%1$s` or `%.2f`, in order. A
/// space is only taken as a flag after a number such as `1$`, since "50 % av" is ordinary
/// writing. Neither
/// is a hyphen that joins a number's percent sign to a word, as in "100%-ig".
pub(crate) fn placeholders(text: &str) -> Vec<Range<usize>> {
    let bytes = text.as_bytes();
    let skip = |from: usize, wanted: fn(u8) -> bool| {
        from + bytes[from..]
            .iter()
            .take_while(|&&byte| wanted(byte))
            .count()
    };
    let is_digit: fn(u8) -> bool = |byte| byte.is_ascii_digit();

    let mut found = Vec::new();
    let mut start = 0;
    while let Some(offset) = text[start..].find('%') {
        start += offset;
        let mut end = start + 1;
        if bytes.get(end) == Some(&b'%') {
            start = end + 1;
            continue;
        }
        let ends_a_number = start > 0 && is_digit(bytes[start - 1]);
        let joins_a_word = text[end..]
            .strip_prefix('-')
            .is_some_and(|rest| rest.starts_with(char::is_alphabetic));
        if ends_a_number && joins_a_word {
            start = end;
            continue;
        }
        let number_end = skip(end, is_digit);
        let is_numbered = number_end > end && bytes.get(number_end) == Some(&b'$');
        if is_numbered {
            end = skip(number_end + 1, |byte| b"-+#0 ".contains(&byte));
        } else {
            end = skip(end, |byte| b"-+#0".contains(&byte));
        }
        end = skip(end, |byte| byte.is_ascii_digit() || byte == b'*');
        if bytes.get(end) == Some(&b'.') {
            end = skip(end + 1, |byte| byte.is_ascii_digit() || byte == b'*');
        }
        let is_wide = bytes.get(end) == Some(&b'w')
            && bytes
                .get(end + 1)
                .is_some_and(|byte| b"cCsS".contains(byte));
        if is_wide {
            end += 1;
        } else if let Some(length) = SIZED_LENGTHS
            .iter()
            .find(|length| text[end..].starts_with(**length))
        {
            end += length.len();
        } else {
            end = skip(end, |byte| b"hlLzjtI".contains(&byte));
        }
        let conversions: &[u8] = if is_wide {
            b"cCsS"
        } else {
            b"diouxXeEfFgGaAcspnS"
        };
        if bytes
            .get(end)
            .is_some_and(|byte| conversions.contains(byte))
        {
            end += 1;
            found.push(start..end);
            start = end;
        } else {
            start += 1;
        }
    }
    found
}

/// The text with the numbers taken out of its placeholders, `%1$s` becoming `%s`. A text
/// whose numbers are not 1, 2, 3 in this order stays as it is, since it would take other
/// values without them.
pub(crate) fn without_numbers(text: &str) -> String {
    let numbers: Vec<Range<usize>> = placeholders(text)
        .into_iter()
        .filter(|range| !text[range.clone()].contains('*'))
        .filter_map(|range| {
            let (digits, _) = text[range.start + 1..range.end].split_once('$')?;
            Some(range.start + 1..range.start + 1 + digits.len() + 1)
        })
        .collect();
    let in_order = numbers
        .iter()
        .zip(1..)
        .all(|(range, place): (_, usize)| text[range.start..range.end - 1].parse() == Ok(place));
    let mut out = text.to_string();
    if in_order {
        // From the end, so that the earlier places stay where they are.
        for range in numbers.into_iter().rev() {
            out.replace_range(range, "");
        }
    }
    out
}

/// The text with its placeholders numbered in their order, `%s` becoming `%1$s`. A text
/// that already has a number stays as it is.
pub(crate) fn with_numbers(text: &str) -> String {
    let found: Vec<Range<usize>> = placeholders(text)
        .into_iter()
        .filter(|range| !text[range.clone()].contains('*'))
        .collect();
    let mut out = text.to_string();
    if found.iter().any(|range| text[range.clone()].contains('$')) {
        return out;
    }
    for (place, range) in found.iter().enumerate().rev() {
        out.insert_str(range.start + 1, &format!("{}$", place + 1));
    }
    out
}

/// The text with its placeholders written the way `english` has them: numbered where the
/// English numbers them, plain where it does not. `text` is as the console stores it, since
/// Aurora takes plain values in that order. It stays as it is unless every placeholder is of
/// the same kind as the value it would get, so that nothing is guessed.
pub(crate) fn in_english_form(text: &str, english: &str) -> String {
    let values = placeholders(english)
        .into_iter()
        .map(|range| &english[range])
        .filter(|value| !takes_width(value));
    let found: Vec<&str> = placeholders(text)
        .into_iter()
        .map(|range| &text[range])
        .filter(|value| !takes_width(value))
        .collect();
    let numbered_values: Vec<(Option<usize>, ValueKind)> = values
        .map(|value| (number_of(value), ValueKind::of(value)))
        .collect();
    if found.is_empty() || numbered_values.is_empty() {
        return text.to_string();
    }

    let is_english_numbered = numbered_values.iter().all(|(number, _)| number.is_some());
    let is_english_plain = numbered_values.iter().all(|(number, _)| number.is_none());
    let is_plain = found.iter().all(|value| number_of(value).is_none());
    let takes_its_value = |(value, place): (&&str, usize)| {
        numbered_values
            .iter()
            .any(|&(number, kind)| number == Some(place) && kind == ValueKind::of(value))
    };
    if is_english_numbered && is_plain && found.iter().zip(1..).all(takes_its_value) {
        return with_numbers(text);
    }

    let has_its_place = |(value, place): (&&str, usize)| {
        number_of(value) == Some(place)
            && numbered_values
                .get(place - 1)
                .is_some_and(|&(_, kind)| kind == ValueKind::of(value))
    };
    if is_english_plain && found.iter().zip(1..).all(has_its_place) {
        return without_numbers(text);
    }
    text.to_string()
}

/// Whether a placeholder still has a number.
pub(crate) fn has_numbers(text: &str) -> bool {
    placeholders(text)
        .into_iter()
        .any(|range| number_of(&text[range]).is_some())
}

/// The most characters of a broken placeholder that a message shows.
const MAX_BROKEN_LENGTH: usize = 12;

/// The first `%` of a formatted text that is neither `%%` nor the start of a whole
/// placeholder, with the plain characters that follow it.
pub(crate) fn broken_percent(text: &str) -> Option<&str> {
    let whole = placeholders(text);
    let mut from = 0;
    while let Some(offset) = text[from..].find('%') {
        let start = from + offset;
        if text[start + 1..].starts_with('%') {
            from = start + 2;
            continue;
        }
        // They are in the order of the text, so this needs no look at all of them.
        let found = whole
            .binary_search_by_key(&start, |range| range.start)
            .ok()
            .map(|place| &whole[place])
            .filter(|range| !takes_width(&text[range.start..range.end]));
        if let Some(placeholder) = found {
            from = placeholder.end;
            continue;
        }
        let length = 1 + text[start + 1..]
            .bytes()
            .take(MAX_BROKEN_LENGTH - 1)
            .take_while(u8::is_ascii_graphic)
            .count();
        return Some(&text[start..start + length]);
    }
    None
}
