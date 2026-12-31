//! Finds what would make Aurora refuse a pack, or leave it incomplete.

use std::collections::HashMap;

use crate::format_check::check_format;
use crate::line_breaks;
use crate::placeholders::placeholders;
use crate::png::{FLAG_SIDE, is_flag};
use crate::purpose::Purpose;
use crate::version_rules::{
    file_extension, has_nameless_main, has_positional_values, is_loose_table, version_text,
};
use crate::xml::with_crlf;
use crate::{
    Details, MAIN_SECTION, MAX_FILE_NAME, Problem, Severity, Source, Strings, VERSION_TEXT,
    completion, loose, shape,
};

/// The text that tells which language a pack is in.
const LOCALE_ID: &str = "DynamicStrings.IDS_LOCALE_ID";
const ENGLISH_CODE: &str = "en-US";
/// What a reader puts where it could not tell which character was meant.
const LOST_CHARACTER: char = '\u{fffd}';
/// How the name of a list of choices ends. Its text has one choice on each line.
const LIST_ENDING: &str = ".ItemsText";
/// Names that Windows keeps for devices, whatever follows the first dot.
const DEVICE_NAMES: [&str; 22] = [
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];
/// A folder with this ending would be taken for one of the source files.
const SOURCE_EXTENSION: &str = ".xml";
/// Checks a translation that is to be shared or published, against the English texts for
/// its version. `folder` is its folder name, such as `sv-SE_Sopor`, which becomes the pack's
/// file name. `folder_version` is the version folder it is in, such as `0.7`.
pub fn run(source: &Source, english: &Strings, folder: &str, folder_version: &str) -> Vec<Problem> {
    run_as(Purpose::Sharing, source, english, folder, folder_version)
}

/// The same check for somebody who builds a pack for their own console. What only the
/// download list needs, and what the build puts right by itself, only warns.
pub fn run_for_pack(
    source: &Source,
    english: &Strings,
    folder: &str,
    folder_version: &str,
) -> Vec<Problem> {
    run_as(Purpose::Building, source, english, folder, folder_version)
}

/// `run` or `run_for_pack`, as `purpose` says.
pub fn run_as(
    purpose: Purpose,
    source: &Source,
    english: &Strings,
    folder: &str,
    folder_version: &str,
) -> Vec<Problem> {
    let mut problems = Vec::new();
    check_details(&mut problems, purpose, &source.details, folder_version);
    check_version_text(&mut problems, purpose, source);
    let mut folder_problems = Vec::new();
    // The one file of Aurora 0.1 and 0.2 is named by its language code.
    if !(folder.is_empty() && is_only_a_table(purpose, folder_version)) {
        check_folder(&mut folder_problems, folder, file_extension(folder_version));
    }
    for mut problem in folder_problems {
        problem.severity = purpose.listed();
        problems.push(problem);
    }
    // Aurora 0.1 and 0.2 show no flags.
    if !is_loose_table(folder_version) {
        check_flag(&mut problems, purpose, &source.flag);
    }
    check_texts(&mut problems, source, english, folder_version);
    check_letter_case(&mut problems, &source.strings, english);
    check_marks(&mut problems, source, english);
    problems
}

/// Whether nothing is made but the table that Aurora 0.1 and 0.2 load, which holds texts and
/// no details.
fn is_only_a_table(purpose: Purpose, folder_version: &str) -> bool {
    purpose == Purpose::Building && is_loose_table(folder_version)
}

/// A pack without a flag, or with another picture, still loads.
fn check_flag(problems: &mut Vec<Problem>, purpose: Purpose, flag: &[u8]) {
    if flag.is_empty() {
        problems.push(with(purpose.listed(), format!(
            "There is no flag, so add flag.png, a PNG picture of {FLAG_SIDE} by {FLAG_SIDE} pixels."
        )));
    } else if !is_flag(flag) {
        problems.push(with(purpose.listed(), format!(
            "flag.png is not a whole PNG picture of {FLAG_SIDE} by {FLAG_SIDE} pixels, so replace it with a PNG file of that size."
        )));
    }
}

/// A mark that says nothing only warns: it stops nothing from working, and the count leaves it
/// out.
fn check_marks(problems: &mut Vec<Problem>, source: &Source, english: &Strings) {
    for name in &source.details.same_as_english {
        let message = match (english.get(name), source.strings.get(name)) {
            (None, _) => format!(
                "\"sameAsEnglish\" in details.json names \"{name}\", which is not an English text, so remove that name from the list."
            ),
            (Some(original), Some(text)) if completion::is_same(text, original) => continue,
            (Some(_), _) => format!(
                "\"sameAsEnglish\" in details.json names \"{name}\", but that text in strings.xml is not the English, so remove the name from the list."
            ),
        };
        problems.push(about(Severity::Warning, name, message));
    }
}

fn check_details(
    problems: &mut Vec<Problem>,
    purpose: Purpose,
    details: &Details,
    folder_version: &str,
) {
    // Aurora leaves a pack out of its list without these. A table on its own holds none.
    let pack_needs = |is_credited: bool| {
        if is_loose_table(folder_version) || is_credited {
            purpose.listed()
        } else {
            Severity::Error
        }
    };
    let has_credit = details
        .credit
        .as_ref()
        .is_some_and(|credit| !credit.trim().is_empty());
    let not_credited = false;
    if details.code.trim().is_empty() {
        // Aurora 0.1 and 0.2 find the file by the code, and newer ones list a pack by it.
        problems.push(error(
            "details.json has no language code, so fill one in, such as sv-SE.".to_string(),
        ));
    }
    let needed = [
        (
            &details.language,
            purpose.listed(),
            "details.json has no language, so fill in the English name of the language, such as Swedish.",
        ),
        (
            &details.display_name,
            pack_needs(not_credited),
            "details.json has no display name, so fill in the name of the language in that language, such as svenska (Sverige).",
        ),
        (
            &details.translator,
            pack_needs(has_credit),
            "details.json has no translator, so fill in your name.",
        ),
    ];
    for (value, severity, message) in needed {
        if value.trim().is_empty() && !is_only_a_table(purpose, folder_version) {
            problems.push(with(severity, message.to_string()));
        }
    }

    // Both go into lists that are read as INI files and shown with any skin's font.
    for (field, value) in [
        ("language", &details.language),
        ("translator", &details.translator),
    ] {
        if value
            .chars()
            .any(|character| character.is_control() || character == ';')
        {
            problems.push(with(
                purpose.listed(),
                format!("The {field} in details.json has a line break or a \";\", so remove it."),
            ));
        }
        if !value.is_ascii() {
            problems.push(with(purpose.listed(), format!(
                "The {field} \"{value}\" in details.json has characters such as accented letters that the download list cannot show, so write it with plain English letters."
            )));
        }
    }

    check_lost_characters(problems, purpose, details, folder_version);

    if is_loose_table(folder_version)
        && !details.code.trim().is_empty()
        && let Err(unknown) = loose::console_code(&details.code, folder_version)
    {
        problems.push(error(format!(
            "{unknown}. Change the code in details.json to one of these if your translation is in that language."
        )));
    }

    let name = &details.display_name;
    if shape::is_shaped(name) && shape::unshape(name) == *name {
        problems.push(Problem {
            severity: Severity::Warning,
            message: "The displayName in details.json is stored in console order, so type it again if you want to edit it."
                .to_string(),
            text: None,
        });
    }

    if details.version != folder_version {
        problems.push(error(format!(
            "details.json says version \"{}\" but the translation is in the {folder_version} folder, so change the version or move the translation.",
            details.version
        )));
    }
}

/// Every field, under its name in details.json.
fn check_lost_characters(
    problems: &mut Vec<Problem>,
    purpose: Purpose,
    details: &Details,
    folder_version: &str,
) {
    let fields = [
        ("language", Some(&details.language)),
        ("displayName", Some(&details.display_name)),
        ("code", Some(&details.code)),
        ("translator", Some(&details.translator)),
        ("credit", details.credit.as_ref()),
        ("version", Some(&details.version)),
        ("source", details.source.as_ref()),
    ];
    for (field, value) in fields {
        // The table of Aurora 0.1 and 0.2 is named by the code and holds no other field.
        if field != "code" && is_only_a_table(purpose, folder_version) {
            continue;
        }
        if value.is_some_and(|value| value.contains(LOST_CHARACTER)) {
            // The console never shows these two.
            let severity = match field {
                "language" | "source" => purpose.listed(),
                _ => Severity::Error,
            };
            problems.push(with(severity, format!(
                "\"{field}\" in details.json has the sign U+FFFD where a character was lost, so type that part again."
            )));
        }
    }
}

fn check_version_text(problems: &mut Vec<Problem>, purpose: Purpose, source: &Source) {
    let version = version_text(&source.details.version);
    let message = match source.strings.get(VERSION_TEXT) {
        Some(value) if value == version => return,
        Some(value) => format!(
            "\"{VERSION_TEXT}\" in strings.xml is \"{value}\", so change it to \"{version}\", which is how Aurora writes the version in details.json, or Aurora will refuse the pack."
        ),
        None => format!(
            "strings.xml has no \"{VERSION_TEXT}\", so add it with the value \"{version}\", or Aurora will refuse the pack."
        ),
    };
    // The build writes the right one.
    problems.push(about(purpose.listed(), VERSION_TEXT, message));
}

/// `extension` is how the built file ends.
pub(crate) fn check_folder(problems: &mut Vec<Problem>, folder: &str, extension: &str) {
    if folder.is_empty() {
        problems.push(error(
            "The translation has no folder name, so put it in a folder such as sv-SE_Sopor."
                .to_string(),
        ));
    }
    let file_name = format!("{folder}{extension}");
    let length = file_name.chars().count();
    if length > MAX_FILE_NAME {
        problems.push(error(format!(
            "The file name {file_name} is {length} characters long but the console allows only {MAX_FILE_NAME}, so shorten the folder name."
        )));
    }
    let is_plain = |character: char| character.is_ascii_alphanumeric() || "-_.".contains(character);
    if !folder.chars().all(is_plain) {
        problems.push(error(format!(
            "The folder name \"{folder}\" may only have the letters A to Z, digits, \"-\", \"_\" and \".\", so rename the folder."
        )));
    }
    if folder.starts_with('.') {
        problems.push(error(format!(
            "The folder name \"{folder}\" starts with a \".\", so rename the folder."
        )));
    }
    if folder.ends_with('.') {
        problems.push(error(format!(
            "The folder name \"{folder}\" ends with a \".\", which Windows drops, so rename the folder."
        )));
    }
    let stem = folder.split('.').next().unwrap_or(folder);
    if DEVICE_NAMES
        .iter()
        .any(|device| stem.eq_ignore_ascii_case(device))
    {
        problems.push(error(format!(
            "The folder name \"{folder}\" is a name that Windows keeps for itself, so rename the folder."
        )));
    }
    if folder.to_ascii_lowercase().ends_with(SOURCE_EXTENSION) {
        problems.push(error(format!(
            "The folder name \"{folder}\" ends with \"{SOURCE_EXTENSION}\", so rename the folder."
        )));
    }
}

fn check_texts(
    problems: &mut Vec<Problem>,
    source: &Source,
    english: &Strings,
    folder_version: &str,
) {
    let strings = &source.strings;
    let code = &source.details.code;
    // The version text has its own check.
    for (name, original) in english.iter().filter(|(name, _)| *name != VERSION_TEXT) {
        let Some(translation) = strings.get(name) else {
            problems.push(about(
                Severity::Error,
                name,
                format!("\"{name}\" is missing from strings.xml, so add a translation for it."),
            ));
            continue;
        };
        check_characters(problems, name, translation);
        let left_in_english = name == LOCALE_ID
            && translation.trim().eq_ignore_ascii_case(ENGLISH_CODE)
            && !code.trim().is_empty()
            && !code.eq_ignore_ascii_case(ENGLISH_CODE);
        if left_in_english {
            problems.push(about(
                Severity::Warning,
                name,
                format!(
                    "\"{name}\" in strings.xml still says {translation}, so change it to {code}, the language code in details.json."
                ),
            ));
        }
        if translation.trim().is_empty() && !original.trim().is_empty() {
            problems.push(about(
                Severity::Warning,
                name,
                format!("\"{name}\" is empty in strings.xml but the English text is not, so translate it."),
            ));
            continue;
        }
        check_list_lines(problems, name, original, translation);
        let expected = printed_values(original);
        // The console gets the text drawn, and fills the values into that.
        let drawn = line_breaks::draw(name, &with_crlf(translation));
        if !expected.is_empty() {
            // A text with values is formatted as a whole, so all of its percent signs count.
            let positional_version =
                has_positional_values(folder_version).then_some(folder_version);
            check_format(
                problems,
                name,
                &expected,
                translation,
                &drawn,
                positional_version,
            );
            continue;
        }
        let found = printed_values(&drawn);
        if !found.is_empty() {
            let message = format!(
                "\"{name}\" in strings.xml has {} where the English text has no placeholders, so Aurora shows it as it is written. Remove it unless that is meant.",
                found.join(" ")
            );
            problems.push(about(Severity::Warning, name, message));
        }
    }

    for (name, translation) in strings
        .iter()
        .filter(|(name, _)| !english.contains_key(*name))
    {
        check_characters(problems, name, translation);
        let is_main = name
            .split_once('.')
            .is_some_and(|(section, _)| section == MAIN_SECTION);
        if is_main && has_nameless_main(folder_version) {
            problems.push(about(
                Severity::Error,
                name,
                format!(
                    "\"{name}\" is not an English text of Aurora {folder_version}. Aurora {folder_version} finds main texts by position, so an extra one would shift the others. Correct its name or remove it from strings.xml."
                ),
            ));
            continue;
        }
        problems.push(about(
            Severity::Warning,
            name,
            format!(
                "\"{name}\" is not an English text of Aurora {folder_version}, so check its name or remove it from strings.xml."
            ),
        ));
    }
}

/// Aurora takes each line of a list for one choice, so a translation needs as many as the English.
fn check_list_lines(problems: &mut Vec<Problem>, name: &str, original: &str, translation: &str) {
    if !name.ends_with(LIST_ENDING) || original.trim().is_empty() {
        return;
    }
    // Line breaks at the very end add no choice. CR LF splits where LF does.
    let lines = |text: &str| text.trim_end_matches(['\r', '\n']).split('\n').count();
    let (expected, found) = (lines(original), lines(translation));
    if expected == found {
        return;
    }
    let message = format!(
        "\"{name}\" in strings.xml has {} but the English list has {}, so keep one line for each choice.",
        counted_lines(found),
        counted_lines(expected)
    );
    problems.push(about(Severity::Warning, name, message));
}

fn counted_lines(count: usize) -> String {
    if count == 1 {
        return format!("{count} line");
    }
    format!("{count} lines")
}

/// The console takes names that differ only in upper and lower case for the same, both for
/// texts and for the sections that become the files of a pack.
fn check_letter_case(problems: &mut Vec<Problem>, strings: &Strings, english: &Strings) {
    let mut names = HashMap::new();
    let mut sections = HashMap::new();
    // English spellings are taken first, so that the other one is reported.
    let (known, unknown): (Vec<&String>, Vec<&String>) =
        strings.keys().partition(|name| english.contains_key(*name));
    for name in known.into_iter().chain(unknown) {
        let section = name
            .split_once('.')
            .map_or(name.as_str(), |(first, _)| first);
        let first_section = *sections.entry(section.to_lowercase()).or_insert(section);
        let first_name = *names.entry(name.to_lowercase()).or_insert(name);
        let message = if first_name != name {
            format!(
                "\"{name}\" and \"{first_name}\" in strings.xml differ only in upper and lower case, which the console cannot tell apart, so rename or remove one of them."
            )
        } else if first_section != section {
            format!(
                "\"{name}\" in strings.xml starts with \"{section}\" where other texts start with \"{first_section}\". The console cannot tell them apart, so write \"{first_section}\" here too."
            )
        } else {
            continue;
        };
        problems.push(about(Severity::Error, name, message));
    }
}

fn check_characters(problems: &mut Vec<Problem>, name: &str, translation: &str) {
    if shape::is_shaped(translation) && shape::unshape(translation) == translation {
        problems.push(about(
            Severity::Warning,
            name,
            format!(
                "\"{name}\" in strings.xml is stored in console order, so type it again if you want to edit it."
            ),
        ));
    }
    if translation.contains(LOST_CHARACTER) {
        problems.push(about(
            Severity::Warning,
            name,
            format!(
                "\"{name}\" in strings.xml has the sign U+FFFD where a character was lost, so type that part again."
            ),
        ));
    }
}

fn printed_values(text: &str) -> Vec<&str> {
    placeholders(text)
        .into_iter()
        .map(|range| &text[range])
        .collect()
}

fn error(message: String) -> Problem {
    with(Severity::Error, message)
}

fn with(severity: Severity, message: String) -> Problem {
    Problem {
        severity,
        message,
        text: None,
    }
}

pub(crate) fn about(severity: Severity, name: &str, message: String) -> Problem {
    Problem {
        severity,
        message,
        text: Some(name.to_string()),
    }
}
