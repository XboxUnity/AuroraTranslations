//! Words the problems of a translation.

use aurora_lang::completion::Completion;
use aurora_lang::{Problem, Severity};

use crate::translation::Translation;

/// Missing texts beyond this many are counted instead of all listed.
const MISSING_SHOWN: usize = 10;
const DIGITS_IN_GROUP: usize = 3;

/// The problems of one translation under its name, errors first. Empty without problems.
pub fn lines(translation: &Translation) -> String {
    if translation.problems.is_empty() {
        return String::new();
    }
    let mut out = format!(
        "{}: {}, {}\n",
        translation.label,
        counted(translation.errors(), "error"),
        counted(translation.warnings(), "warning")
    );

    let is_missing = |problem: &Problem| {
        problem.severity == Severity::Error
            && problem
                .text
                .as_ref()
                .is_some_and(|text| translation.missing.contains(text))
    };
    let missing: Vec<&Problem> = translation
        .problems
        .iter()
        .filter(|problem| is_missing(problem))
        .collect();
    let summarised = missing.len() > MISSING_SHOWN;

    for problem in of(translation, Severity::Error) {
        if !(summarised && is_missing(problem)) {
            out.push_str(&format!("  Must fix: {}\n", problem.message));
        }
    }
    if summarised {
        out.push_str(&format!(
            "  Must fix: {} texts are missing from strings.xml, so add a translation for each. The first {MISSING_SHOWN} are:\n",
            missing.len()
        ));
        for name in missing
            .iter()
            .filter_map(|problem| problem.text.as_ref())
            .take(MISSING_SHOWN)
        {
            out.push_str(&format!("    {name}\n"));
        }
    }
    for problem in of(translation, Severity::Warning) {
        out.push_str(&format!("  Warning: {}\n", problem.message));
    }
    out
}

/// `1,080 of 1,125 translated (96%)`
pub fn completion(completion: Completion) -> String {
    format!(
        "{} of {} translated ({}%)",
        grouped(completion.translated),
        grouped(completion.texts),
        completion.percent()
    )
}

/// The number with a comma between each three digits.
fn grouped(number: usize) -> String {
    let digits = number.to_string();
    let mut out = String::new();
    for (index, digit) in digits.chars().enumerate() {
        if index > 0 && (digits.len() - index).is_multiple_of(DIGITS_IN_GROUP) {
            out.push(',');
        }
        out.push(digit);
    }
    out
}

/// `1 error`, `2 errors`
pub fn counted(count: usize, what: &str) -> String {
    if count == 1 {
        return format!("{count} {what}");
    }
    format!("{count} {what}s")
}

fn of(translation: &Translation, severity: Severity) -> impl Iterator<Item = &Problem> {
    translation
        .problems
        .iter()
        .filter(move |problem| problem.severity == severity)
}
