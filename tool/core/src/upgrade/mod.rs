//! Brings a translation to a newer Aurora version, keeping the work that is done. Nothing is
//! guessed: a text is carried over only under the same name with the same English, or when
//! exactly the same English was translated one way.

mod left_out;
mod matching;
mod suggestion;
mod suggestion_kind;
mod upgrade_summary;
mod upgraded;

use std::collections::{BTreeMap, BTreeSet, HashSet};

pub use left_out::LeftOut;
pub use suggestion::Suggestion;
pub use suggestion_kind::SuggestionKind;
pub use upgrade_summary::UpgradeSummary;
pub use upgraded::Upgraded;

use crate::completion::{self, is_counted, is_same};
use crate::purpose::Purpose;
use crate::version_rules::numbers;
use crate::{Error, Result, Severity, Source, Strings, VERSION_TEXT, check, is_version, pack};
use matching::{Matching, TextMatch, same_for};

/// Upgrades `old` to `new_version`. `existing` is a translation of that language and
/// translator for the new version whose missing texts are to be filled in; its finished
/// texts are never replaced. Without it a new copy is made. `old` is not changed.
pub fn run(
    old: &Source,
    old_english: &Strings,
    new_english: &Strings,
    new_version: &str,
    existing: Option<&Source>,
) -> Result<Upgraded> {
    let old_version = old.details.version.as_str();
    if !is_version(new_version)
        || (is_version(old_version) && numbers(new_version) <= numbers(old_version))
    {
        return Err(Error::NotNewer {
            old: old_version.to_string(),
            new: new_version.to_string(),
        });
    }
    let matching = Matching::new(old, old_english);
    let existing_marks = existing.map(marks_of).unwrap_or_default();

    let mut strings = Strings::new();
    let mut marks = BTreeSet::new();
    let mut suggestions = Vec::new();
    let mut carried = HashSet::new();
    let mut taken_from = BTreeMap::new();
    let mut summary = UpgradeSummary::default();
    for (name, english) in new_english {
        let counted = is_counted(name, english);
        let kept = existing.and_then(|source| source.strings.get(name));
        let is_finished = kept.is_some_and(|text| {
            !text.trim().is_empty() && (!is_same(text, english) || existing_marks.contains(name))
        });
        // What the translation for the new version has stays, when it is done or there is
        // nothing to translate.
        if let Some(text) = kept.filter(|_| is_finished || !counted) {
            strings.insert(name.clone(), text.clone());
            if existing_marks.contains(name) {
                marks.insert(name.clone());
            }
            continue;
        }

        let mut value = english.clone();
        match matching.find(name, english) {
            TextMatch::Found {
                text,
                is_marked,
                from,
            } if name != VERSION_TEXT => {
                taken_from.insert(name.clone(), from);
                value = pack::in_typed_form(name, text, Some(new_english));
                if is_marked {
                    marks.insert(name.clone());
                }
                if counted {
                    carried.insert(name.clone());
                }
            }
            TextMatch::Several(texts) => {
                summary.several_ways += 1;
                suggestions.push(Suggestion {
                    name: name.clone(),
                    kind: SuggestionKind::SeveralWays,
                    old_english: None,
                    texts: in_new_form(name, texts, new_english),
                });
            }
            TextMatch::Changed { old_english, text } if counted => {
                summary.changed += 1;
                suggestions.push(Suggestion {
                    name: name.clone(),
                    kind: SuggestionKind::Changed,
                    old_english: Some(old_english),
                    texts: in_new_form(name, text.into_iter().collect(), new_english),
                });
            }
            TextMatch::New if counted => summary.new += 1,
            _ => {}
        }
        // A text that was not done stays as the English, also in the translation to fill.
        strings.insert(name.clone(), value);
    }
    let left_out = left_out(old, old_english, new_english);
    summary.dropped = left_out.len();

    let base = existing.unwrap_or(old);
    let mut source = Source {
        details: base.details.clone(),
        strings,
        flag: base.flag.clone(),
    };
    if source.flag.is_empty() {
        source.flag.clone_from(&old.flag);
    }
    source.details.version = new_version.to_string();
    source.details.same_as_english = marks.iter().cloned().collect();

    // A carried text that cannot be used is left to do, with the old one beside it.
    for problem in check::run_as(Purpose::Sharing, &source, new_english, "", new_version) {
        let Some(name) = problem.text.filter(|_| problem.severity == Severity::Error) else {
            continue;
        };
        if !carried.remove(&name) {
            continue;
        }
        if let (Some(text), Some(english)) = (source.strings.get_mut(&name), new_english.get(&name))
        {
            let unusable = std::mem::replace(text, english.clone());
            marks.remove(&name);
            taken_from.remove(&name);
            summary.unusable += 1;
            suggestions.push(Suggestion {
                name,
                kind: SuggestionKind::NotUsable,
                old_english: None,
                texts: vec![unusable],
            });
        }
    }
    source.details.same_as_english = marks.iter().cloned().collect();

    summary.carried = carried.len();
    let completion = completion::measure(
        new_english,
        &source.strings,
        &marks.into_iter().collect(),
        &HashSet::new(),
    );
    summary.texts = completion.texts;
    summary.translated = completion.translated;
    summary.percent = completion.percent();
    Ok(Upgraded {
        source,
        summary,
        suggestions,
        left_out,
        taken_from,
    })
}

fn left_out(old: &Source, old_english: &Strings, new_english: &Strings) -> Vec<LeftOut> {
    // A text that only has another name now is not gone.
    let wordings: HashSet<String> = new_english.values().map(|text| same_for(text)).collect();
    old_english
        .iter()
        .filter(|(name, english)| {
            is_counted(name, english)
                && !new_english.contains_key(*name)
                && !wordings.contains(&same_for(english))
        })
        .map(|(name, english)| LeftOut {
            name: name.clone(),
            english: english.clone(),
            text: old
                .strings
                .get(name)
                .filter(|text| !text.trim().is_empty() && !is_same(text, english))
                .cloned(),
        })
        .collect()
}

fn marks_of(source: &Source) -> HashSet<String> {
    source.details.same_as_english.iter().cloned().collect()
}

fn in_new_form(name: &str, texts: Vec<String>, new_english: &Strings) -> Vec<String> {
    texts
        .into_iter()
        .map(|text| pack::in_typed_form(name, text, Some(new_english)))
        .collect()
}
