//! Compares the placeholders of a translation with those of a text that Aurora formats.
//! Aurora hands these texts to `_vswprintf_p`, so a mistake garbles them or crashes it.

use crate::check::about;
use crate::placeholders::{broken_percent, placeholders};
use crate::value_kind::ValueKind;
use crate::{Problem, Severity};

/// A value that the English text has Aurora fill in.
struct Value<'a> {
    number: usize,
    kind: ValueKind,
    placeholder: &'a str,
}

/// `english` are the placeholders of the English text, of which there is at least one.
/// `drawn` is the translation as the console gets it, which is what counts. Placeholders
/// without a number take the values in the order they stand there. Messages show mistakes
/// as they are in `typed`, the translation as it was written. `positional_version` is the
/// Aurora version when it takes the values by their position and not by their number.
pub(crate) fn check_format(
    problems: &mut Vec<Problem>,
    name: &str,
    english: &[&str],
    typed: &str,
    drawn: &str,
    positional_version: Option<&str>,
) {
    let values: Vec<Value> = english
        .iter()
        .zip(1..)
        .map(|(&placeholder, place)| Value {
            number: number_of(placeholder).unwrap_or(place),
            kind: ValueKind::of(placeholder),
            placeholder,
        })
        .collect();
    let mut report = |severity, message: String| {
        problems.push(about(
            severity,
            name,
            format!("\"{name}\" in strings.xml {message}"),
        ));
    };

    if let Some(broken) = broken_percent(drawn) {
        let broken = broken_percent(typed).unwrap_or(broken);
        report(
            Severity::Error,
            format!(
                "has \"{broken}\", which is not a whole placeholder, so write a placeholder as the English text has it, such as {}, or %% for a percent sign.",
                english[0]
            ),
        );
    }

    let found: Vec<&str> = placeholders(drawn)
        .into_iter()
        .map(|range| &drawn[range])
        .filter(|placeholder| !takes_width(placeholder))
        .collect();
    let (numbered, plain): (Vec<&str>, Vec<&str>) = found
        .into_iter()
        .partition(|placeholder| number_of(placeholder).is_some());
    let is_mixed = !numbered.is_empty() && !plain.is_empty();
    let is_english_numbered = english
        .iter()
        .all(|placeholder| number_of(placeholder).is_some());

    // The numbers of the values that the translation shows.
    let mut shown: Vec<usize> = numbered.iter().filter_map(|one| number_of(one)).collect();
    let mut to_compare: Vec<(usize, &str)> = numbered
        .iter()
        .filter_map(|&one| number_of(one).map(|number| (number, one)))
        .collect();

    if is_english_numbered && !plain.is_empty() {
        let mut replacements = Vec::new();
        for (&placeholder, place) in plain.iter().zip(0..) {
            let kind = ValueKind::of(placeholder);
            // The first value of this kind that is not shown yet is the likely one.
            let meant = values
                .iter()
                .find(|value| value.kind == kind && !shown.contains(&value.number))
                .or_else(|| values.iter().find(|value| value.kind == kind))
                .unwrap_or(&values[place.min(values.len() - 1)]);
            shown.push(meant.number);
            replacements.push(format!(
                "write {} instead of {placeholder}",
                meant.placeholder
            ));
        }
        let mut message = format!(
            "has a placeholder without a number, so {}.",
            replacements.join(", and ")
        );
        if is_mixed {
            message.push_str(" Numbered and unnumbered placeholders cannot be mixed in one text.");
        }
        report(Severity::Error, message);
    } else {
        if is_mixed {
            report(
                Severity::Error,
                format!(
                    "has both numbered and unnumbered placeholders, which cannot be mixed in one text, so write them as the English text has them: {}.",
                    english.join(" ")
                ),
            );
        } else if !is_english_numbered && !numbered.is_empty() {
            report(
                Severity::Error,
                format!(
                    "has {}, but the English text has no number there, so write {} as in the English.",
                    numbered.join(" "),
                    english.join(" ")
                ),
            );
        }
        for (&placeholder, place) in plain.iter().zip(1..) {
            shown.push(place);
            to_compare.push((place, placeholder));
        }
    }

    for (number, placeholder) in to_compare {
        let of_number = || values.iter().filter(|value| value.number == number);
        let Some(first) = of_number().next() else {
            report(
                Severity::Error,
                format!(
                    "has \"{placeholder}\" for value number {number}, which the English text does not have, so use only {}.",
                    english.join(" ")
                ),
            );
            continue;
        };
        if of_number().any(|value| value.kind == ValueKind::of(placeholder)) {
            continue;
        }
        let space_note = if placeholder.contains(' ') {
            " The space does not end the placeholder, so the letter after it is part of it."
        } else {
            ""
        };
        report(
            Severity::Error,
            format!(
                "has \"{placeholder}\" where the English text has {}, which is another kind of value, so write {} there.{space_note}",
                first.placeholder, first.placeholder
            ),
        );
    }

    if let Some(version) = positional_version
        && !is_mixed
        && !numbered.is_empty()
    {
        let numbers: Vec<usize> = numbered.iter().filter_map(|one| number_of(one)).collect();
        let is_known = |number: &usize| values.iter().any(|value| value.number == *number);
        // A number that the English does not have is already reported.
        if numbers.iter().all(is_known) && !is_counting(&numbers) {
            let mut message = format!(
                "has {}, but Aurora {version} fills in the values in the order of the English and cannot change that order, so write them as {}, in this order and each once. Change the words around them if the sentence needs it.",
                numbered.join(" "),
                english.join(" ")
            );
            let typed_numbers: Vec<usize> = placeholders(typed)
                .into_iter()
                .filter_map(|range| number_of(&typed[range]))
                .collect();
            if is_counting(&typed_numbers) {
                message.push_str(
                    " The console draws a right to left text from its end, which puts them in another order than you typed.",
                );
            }
            report(Severity::Error, message);
        }
    }

    let mut left_out: Vec<&Value> = Vec::new();
    for value in &values {
        let is_listed = left_out.iter().any(|other| other.number == value.number);
        if !shown.contains(&value.number) && !is_listed {
            left_out.push(value);
        }
    }
    if left_out.is_empty() {
        return;
    }
    let names: Vec<&str> = left_out.iter().map(|value| value.placeholder).collect();
    let mut message = format!(
        "leaves out {} of the English text, so add it unless that is on purpose.",
        names.join(" ")
    );
    for value in left_out {
        if let Some(mistyped) = mistyped_percent(typed, value.number) {
            message.push_str(&format!(
                " It has \"{mistyped}\", where the % was probably mistyped as $, so write {}.",
                value.placeholder
            ));
        }
    }
    report(Severity::Warning, message);
}

/// Whether the numbers are 1, 2, 3 and so on.
fn is_counting(numbers: &[usize]) -> bool {
    numbers
        .iter()
        .zip(1..)
        .all(|(&number, place)| number == place)
}

/// The number of a numbered placeholder such as `%2$s`.
pub(crate) fn number_of(placeholder: &str) -> Option<usize> {
    let (digits, _) = placeholder.strip_prefix('%')?.split_once('$')?;
    // Only digits come before the `$`, so what does not fit is just very large.
    Some(digits.parse().unwrap_or(usize::MAX))
}

/// Whether a placeholder takes its width or precision from a value of its own.
pub(crate) fn takes_width(placeholder: &str) -> bool {
    placeholder.contains('*')
}

/// A placeholder written with `$` for its `%`, such as `$1$s`.
fn mistyped_percent(text: &str, number: usize) -> Option<String> {
    let start = format!("${number}$");
    let at = text.find(&start)?;
    Some(text[at..].chars().take(start.len() + 1).collect())
}
