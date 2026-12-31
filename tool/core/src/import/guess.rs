//! Which Aurora version a file is for.

use serde_json::Value;

use super::details_fields;
use super::raw_contents::RawContents;
use crate::version_rules::{MAIN_TEXTS, is_loose_table, version_of_text};
use crate::{MAIN_SECTION, VERSION_TEXT, is_version};

/// The version that `text` states, without what may follow it, as in `0.7b`.
fn stated(text: &str) -> Option<String> {
    let text = version_of_text(text.trim());
    let version = text.trim_end_matches(|last: char| last.is_ascii_alphabetic());
    is_version(version).then(|| version.to_string())
}

/// The version and whether the file leaves no doubt about it.
pub(super) fn version(read: &RawContents) -> (Option<String>, bool) {
    let field = read
        .fields
        .get(details_fields::VERSION)
        .and_then(Value::as_str)
        .and_then(stated);
    let text = read
        .named
        .iter()
        .find(|(name, _)| name == VERSION_TEXT)
        .and_then(|(_, value)| stated(value));
    let main_prefix = format!("{MAIN_SECTION}.");
    let count = read.declared.max(
        read.named
            .iter()
            .filter(|(name, _)| name.starts_with(&main_prefix))
            .count(),
    );
    let by_count = MAIN_TEXTS
        .iter()
        .find(|&&(_, texts)| texts == count)
        .map(|&(found, _)| found.to_string());
    match (field, text) {
        (Some(field), Some(text)) if field != text => {
            // The file contradicts itself, so the user is asked.
            let best = if by_count.as_ref() == Some(&field) {
                field
            } else {
                text
            };
            return (Some(best), false);
        }
        (Some(found), _) | (None, Some(found)) => return (Some(found), true),
        (None, None) => {}
    }
    // A table of 0.1 or 0.2 states it in one of its rows.
    let in_rows = read
        .nameless
        .iter()
        .filter_map(|value| stated(value))
        .find(|found| is_loose_table(found));
    if by_count.is_some() {
        return (by_count, true);
    }
    if let Some(found) = in_rows {
        return (Some(found), true);
    }
    let nearest = MAIN_TEXTS
        .iter()
        .min_by_key(|&&(_, texts)| texts.abs_diff(count))
        .map(|&(found, _)| found.to_string());
    (nearest, false)
}
