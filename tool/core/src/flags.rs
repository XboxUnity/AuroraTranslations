//! Finds a flag for a translation that has none, among the other translations.

use std::cmp::Reverse;
use std::collections::HashSet;

use crate::equivalent::same_language;
pub use crate::flag_candidate::FlagCandidate;
use crate::png::is_flag;
use crate::version_rules::numbers;

/// Whether `data` can be used as the flag of a translation.
pub fn is_usable(data: &[u8]) -> bool {
    is_flag(data)
}

/// The candidate whose flag fits the language `code` in `version` best: the same code in the
/// same version, then in the newest one. Then a code that means the same, and a code without
/// a region with the only region that its language has. Never another country.
pub fn pick(code: &str, version: &str, candidates: &[FlagCandidate]) -> Option<usize> {
    let best = |fits: &dyn Fn(&str) -> bool| {
        candidates
            .iter()
            .enumerate()
            .filter(|(_, candidate)| fits(&candidate.code))
            .max_by_key(|&(index, candidate)| {
                (
                    candidate.version == version,
                    numbers(&candidate.version),
                    Reverse(index),
                )
            })
            .map(|(index, _)| index)
    };
    if let Some(found) = best(&|other| other.eq_ignore_ascii_case(code))
        .or_else(|| best(&|other| same_language(other, code)))
    {
        return Some(found);
    }

    let (language, region) = split(code);
    let regions: HashSet<String> = candidates
        .iter()
        .map(|candidate| split(&candidate.code))
        .chain([(language, region)])
        .filter(|(other, _)| other.eq_ignore_ascii_case(language))
        .filter_map(|(_, region)| region.map(str::to_ascii_lowercase))
        .collect();
    if regions.len() != 1 {
        return None;
    }
    best(&|other| {
        let (other_language, other_region) = split(other);
        other_language.eq_ignore_ascii_case(language) && other_region.is_none() != region.is_none()
    })
}

fn split(code: &str) -> (&str, Option<&str>) {
    match code.split_once('-') {
        Some((language, region)) => (language, Some(region)),
        None => (code, None),
    }
}
