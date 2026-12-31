//! How much of a translation is done. The command line tool, the page and the published
//! lists all count here.

use std::collections::{BTreeSet, HashSet};

use crate::placeholders::placeholders;
use crate::{Strings, VERSION_TEXT};

pub use crate::completion_total::Completion;
pub use crate::text_state::TextState;

/// The fewest published translations of a version that can tell what is usually left as the
/// English.
pub const MIN_PUBLISHED_FOR_USUAL: usize = 5;
/// Units written with a number, which are no words to translate.
const UNITS: [&str; 1] = ["px"];
/// What starts a name that Aurora replaces, such as `$VERSION`.
const NAME_SIGN: char = '$';

/// Whether there is something to translate in the English text `original` called `name`: a
/// letter is left without its placeholders, `$NAMES` and units. The version text never counts.
pub fn is_counted(name: &str, original: &str) -> bool {
    if name == VERSION_TEXT {
        return false;
    }
    let mut plain = String::new();
    let mut from = 0;
    for range in placeholders(original) {
        plain.push_str(&original[from..range.start]);
        plain.push(' ');
        from = range.end;
    }
    plain.push_str(&original[from..]);

    let is_name_part = |character: char| {
        character.is_ascii_uppercase() || character.is_ascii_digit() || character == '_'
    };
    let mut parts = plain.split(NAME_SIGN);
    let before_first = parts.next().unwrap_or_default();
    std::iter::once(before_first)
        .chain(parts.map(|part| part.trim_start_matches(is_name_part)))
        .flat_map(|part| part.split(|character: char| !character.is_alphabetic()))
        .any(|word| !word.is_empty() && !UNITS.contains(&word))
}

/// Whether two texts are the same, however their lines end.
pub fn is_same(text: &str, other: &str) -> bool {
    text.replace("\r\n", "\n") == other.replace("\r\n", "\n")
}

/// Where each English text stands in a translation, in the order of the English. `marked` are
/// the texts the translator marked as finished, and `usual` those that are usually left as
/// the English.
pub fn states(
    english: &Strings,
    strings: &Strings,
    marked: &HashSet<String>,
    usual: &HashSet<String>,
) -> Vec<TextState> {
    english
        .iter()
        .map(|(name, original)| {
            let counted = is_counted(name, original);
            let translation = strings.get(name);
            let same = translation.is_some_and(|text| is_same(text, original));
            // An empty text shows nothing on the console.
            let shown = translation.is_some_and(|text| !text.trim().is_empty());
            let translated =
                counted && shown && (!same || marked.contains(name) || usual.contains(name));
            TextState {
                name: name.clone(),
                counted,
                translated,
                same,
            }
        })
        .collect()
}

pub fn measure(
    english: &Strings,
    strings: &Strings,
    marked: &HashSet<String>,
    usual: &HashSet<String>,
) -> Completion {
    let states = states(english, strings, marked, usual);
    Completion {
        texts: states.iter().filter(|state| state.counted).count(),
        translated: states.iter().filter(|state| state.translated).count(),
    }
}

/// The names that at least half of the published translations of a version leave as the
/// English. None while there are fewer than [`MIN_PUBLISHED_FOR_USUAL`].
pub fn usually_same(english: &Strings, published: &[&Strings]) -> BTreeSet<String> {
    if published.len() < MIN_PUBLISHED_FOR_USUAL {
        return BTreeSet::new();
    }
    english
        .iter()
        .filter(|(name, original)| is_counted(name, original))
        .filter(|(name, original)| {
            let kept = published
                .iter()
                .filter(|strings| {
                    strings
                        .get(*name)
                        .is_some_and(|text| is_same(text, original))
                })
                .count();
            kept * 2 >= published.len()
        })
        .map(|(name, _)| name.clone())
        .collect()
}
