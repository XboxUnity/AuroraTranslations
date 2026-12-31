use std::collections::HashMap;

use indexmap::IndexMap;

use super::marks_of;
use crate::completion::{is_counted, is_same};
use crate::placeholders::without_numbers;
use crate::{Source, Strings, pack};

/// What the old translation has for a text of the new version.
pub(super) enum TextMatch {
    Found {
        text: String,
        is_marked: bool,
        /// The old names that have this translation.
        from: Vec<String>,
    },
    Several(Vec<String>),
    Changed {
        old_english: String,
        text: Option<String>,
    },
    New,
    /// The English is known, but it was not translated.
    Untranslated,
}

type Ways = IndexMap<String, Vec<String>>;

pub(super) struct Matching<'a> {
    old_english: &'a Strings,
    /// The finished texts, numbered as their old English is.
    finished: HashMap<&'a str, String>,
    marks: std::collections::HashSet<String>,
    /// For each English, the ways it was translated, each with the names that have it.
    by_english: HashMap<String, Ways>,
}

impl<'a> Matching<'a> {
    pub(super) fn new(old: &'a Source, old_english: &'a Strings) -> Self {
        let marks = marks_of(old);
        let mut finished = HashMap::new();
        let mut by_english: HashMap<String, Ways> = HashMap::new();
        for (name, english) in old_english {
            let ways = by_english.entry(same_for(english)).or_default();
            let Some(text) = old.strings.get(name) else {
                continue;
            };
            let is_done = !is_counted(name, english)
                || (!text.trim().is_empty() && (!is_same(text, english) || marks.contains(name)));
            if is_done {
                // Plain values are numbered by the English they were translated from.
                let text = pack::in_typed_form(name, text.clone(), Some(old_english));
                ways.entry(text.replace("\r\n", "\n"))
                    .or_default()
                    .push(name.clone());
                finished.insert(name.as_str(), text);
            }
        }
        Self {
            old_english,
            finished,
            marks,
            by_english,
        }
    }

    /// The same name with the same English comes first. A name that the old version does not
    /// have is matched by exactly the same English, but only for texts with words: a size
    /// or another value belongs to its own place.
    pub(super) fn find(&self, name: &str, english: &str) -> TextMatch {
        if let Some(old) = self.old_english.get(name) {
            let text = self.finished.get(name).cloned();
            if same_for(old) != same_for(english) {
                return TextMatch::Changed {
                    old_english: old.clone(),
                    text,
                };
            }
            return match text {
                Some(text) => TextMatch::Found {
                    text,
                    is_marked: self.marks.contains(name),
                    from: vec![name.to_string()],
                },
                None => TextMatch::Untranslated,
            };
        }
        let ways = self
            .by_english
            .get(&same_for(english))
            .filter(|_| is_counted(name, english));
        match ways {
            None => TextMatch::New,
            Some(ways) if ways.len() > 1 => TextMatch::Several(ways.keys().cloned().collect()),
            Some(ways) => match ways.first() {
                Some((text, names)) => TextMatch::Found {
                    text: text.replace('\n', "\r\n"),
                    is_marked: false,
                    from: names.clone(),
                },
                None => TextMatch::Untranslated,
            },
        }
    }
}

/// English texts that differ only in the numbers of their placeholders, in the same order,
/// or in how their lines end, ask for the same translation.
pub(super) fn same_for(english: &str) -> String {
    without_numbers(&english.replace("\r\n", "\n"))
}
