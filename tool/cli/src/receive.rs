//! `aurora-lang receive`, which takes in a translation that someone shared as text.
//! The text comes from a stranger.

use std::fs::{self, File};
use std::io::{ErrorKind, Read};
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use aurora_lang::completion::{self, Completion};
use aurora_lang::{Problem, Severity, Source, Strings, check, flags, pack, share, xml};

use crate::output;
use crate::progress::Progress;
use crate::receive_counts::ReceiveCounts;
use crate::receive_message::ReceiveMessage;
use crate::receive_report::ReceiveReport;
use crate::receive_status::ReceiveStatus;
use crate::translation::{self, DETAILS_FILE, FLAG_FILE, STRINGS_FILE};
use crate::usual;
use crate::version::{ENGLISH_FILE, Version};

/// The exit code when the translation has problems, which the report lists.
const EXIT_PROBLEMS: u8 = 1;
/// The exit code when something else went wrong and there may be no report.
pub const EXIT_FAILURE: u8 = 2;
/// Far more than the shared text itself may be, so that the text around it fits.
const MAX_INPUT_BYTES: u64 = 1024 * 1024;
const MAX_MESSAGES: usize = 30;
const MAX_MESSAGE_CHARACTERS: usize = 400;
const MAX_NAME_CHARACTERS: usize = 100;
/// Shown in place of a character that could break a message apart or format it.
const HIDDEN_CHARACTER: char = '?';
const STEPS: usize = 3;
/// The line and paragraph separators, the bidirectional controls and the backtick.
const DISTURBING: [char; 15] = [
    '`', '\u{2028}', '\u{2029}', '\u{61c}', '\u{200e}', '\u{200f}', '\u{202a}', '\u{202b}',
    '\u{202c}', '\u{202d}', '\u{202e}', '\u{2066}', '\u{2067}', '\u{2068}', '\u{2069}',
];

pub fn run(translations: &Path, input: &Path, report_file: &Path) -> Result<ExitCode, String> {
    let mut progress = Progress::new(STEPS);
    progress.step("Reading the text");
    let data = read_input(input)?;

    progress.step("Checking the translation");
    let report = receive(translations, data.as_deref())?;

    progress.step("Writing the report");
    let json = serde_json::to_vec_pretty(&report)
        .map_err(|error| format!("{}: cannot be written ({error})", report_file.display()))?;
    output::write(report_file, &json)?;
    if !report.ok {
        println!("The translation has problems ({})", progress.elapsed());
        return Ok(ExitCode::from(EXIT_PROBLEMS));
    }
    println!("Done ({})", progress.elapsed());
    Ok(ExitCode::SUCCESS)
}

/// The file's content, or nothing when it is too large to be looked at.
fn read_input(input: &Path) -> Result<Option<Vec<u8>>, String> {
    let cannot_read =
        |error: std::io::Error| format!("{}: cannot be read ({error})", input.display());
    let mut data = Vec::new();
    File::open(input)
        .map_err(cannot_read)?
        .take(MAX_INPUT_BYTES + 1)
        .read_to_end(&mut data)
        .map_err(cannot_read)?;
    if data.len() as u64 > MAX_INPUT_BYTES {
        return Ok(None);
    }
    Ok(Some(data))
}

/// Reads and checks the text, and writes the translation when it has no errors.
/// An `Err` is a fault that is not the translator's.
fn receive(translations: &Path, data: Option<&[u8]>) -> Result<ReceiveReport, String> {
    let mut report = ReceiveReport::default();
    let Some(data) = data else {
        return Ok(refused(
            report,
            "The text is far too large to be a translation.",
        ));
    };
    let Ok(text) = std::str::from_utf8(data) else {
        return Ok(refused(
            report,
            "The text is not saved as UTF-8 text, so save it as UTF-8.",
        ));
    };
    let header = match share::header(text) {
        Ok(header) => header,
        Err(error) => return Ok(refused(report, &error.to_string())),
    };
    let (folder, version_name) = (header.folder, header.version);
    report.folder = Some(folder.clone());
    report.version = Some(version_name.clone());

    let version_folder = translations.join(&version_name);
    refuse_link(&version_folder)?;
    let english_file = version_folder.join(ENGLISH_FILE);
    refuse_link(&english_file)?;
    if !exists(&english_file)? {
        return Ok(refused(
            report,
            &format!(
                "There is no Aurora {version_name} to translate here, so open the translation page again and share it again."
            ),
        ));
    }
    let version = Version::load(translations, &version_name)?;
    let mut source = match share::read(text, &version.english) {
        Ok(source) => source,
        Err(error) => return Ok(refused(report, &error.to_string())),
    };
    report.language = Some(cleaned(&source.details.language, MAX_NAME_CHARACTERS));
    report.translator = Some(cleaned(&source.details.translator, MAX_NAME_CHARACTERS));

    let target = version_folder.join(&folder);
    if let Some(other) = other_letter_case(&version_folder, &folder)? {
        return Ok(refused(
            report,
            &format!(
                "There is already a translation in the folder {other}, which differs from {folder} only in capital and small letters, so give the folder exactly that name."
            ),
        ));
    }
    refuse_link(&target)?;
    for file in [STRINGS_FILE, DETAILS_FILE, FLAG_FILE] {
        refuse_link(&target.join(file))?;
    }

    let mut problems = check::run(&source, &version.english, &folder, &version_name);
    let has_errors = |problems: &[Problem]| {
        problems
            .iter()
            .any(|problem| problem.severity == Severity::Error)
    };
    if !has_errors(&problems)
        && let Err(error) = pack::build(&source)
    {
        problems.push(Problem {
            severity: Severity::Error,
            message: error.to_string(),
            text: None,
        });
    }

    tidy_marks(&mut source, &version.english);
    let measured = measure(&version_folder, &folder, &source, &version.english)?;

    let published = read_published(&target)?;
    // Nothing asks for a flag there, but what is taken in must be one. The published one stays.
    if pack::is_loose_table(&version_name) && !flags::is_usable(&source.flag) {
        source.flag = published
            .as_ref()
            .map(|published| published.flag.clone())
            .unwrap_or_default();
    }
    let mut changed = None;
    report.status = Some(ReceiveStatus::New);
    if let Some(published) = &published {
        let translator = &published.details.translator;
        changed = Some(differences(&published.strings, &source.strings));
        report.changed_details = changed_details(published, &source);
        report.published_translator = Some(cleaned(translator, MAX_NAME_CHARACTERS));
        let is_same = translator
            .trim()
            .eq_ignore_ascii_case(source.details.translator.trim());
        report.status = if is_same {
            Some(ReceiveStatus::Changed)
        } else {
            Some(ReceiveStatus::SomeoneElse)
        };
    }
    report.counts = Some(counts(measured, &problems, changed));

    let writable = !has_errors(&problems);
    list_problems(&mut report, problems);
    if writable {
        write(
            &target,
            &source,
            published.map(|published| published.strings),
        )?;
        report.ok = true;
    }
    Ok(report)
}

fn refused(mut report: ReceiveReport, message: &str) -> ReceiveReport {
    report.messages.push(ReceiveMessage {
        severity: Severity::Error,
        message: cleaned(message, MAX_MESSAGE_CHARACTERS),
    });
    report
}

fn list_problems(report: &mut ReceiveReport, mut problems: Vec<Problem>) {
    // Stable, so each group keeps the order of the check.
    problems.sort_by_key(|problem| problem.severity != Severity::Error);
    report.more_messages = problems.len().saturating_sub(MAX_MESSAGES);
    report.messages = problems
        .into_iter()
        .take(MAX_MESSAGES)
        .map(|problem| ReceiveMessage {
            severity: problem.severity,
            message: cleaned(&problem.message, MAX_MESSAGE_CHARACTERS),
        })
        .collect();
}

/// Without control characters, bidirectional controls, line breaks and backticks, and no
/// longer than `limit`.
fn cleaned(text: &str, limit: usize) -> String {
    text.chars()
        .take(limit)
        .map(|character| {
            if character.is_control() || DISTURBING.contains(&character) {
                HIDDEN_CHARACTER
            } else {
                character
            }
        })
        .collect()
}

fn exists(path: &Path) -> Result<bool, String> {
    path.try_exists()
        .map_err(|error| format!("{}: cannot be read ({error})", path.display()))
}

/// Refuses a symbolic link or junction, so that nothing is read or written elsewhere.
fn refuse_link(path: &Path) -> Result<(), String> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.is_symlink() => Err(format!(
            "{}: this is a link, which is not followed",
            path.display()
        )),
        Ok(_) => Ok(()),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
        Err(error) => Err(format!("{}: cannot be read ({error})", path.display())),
    }
}

/// The name of an entry that is the folder's name in other letter case.
fn other_letter_case(version_folder: &Path, folder: &str) -> Result<Option<String>, String> {
    Ok(output::list(version_folder)?
        .iter()
        .map(|path| output::name_of(path))
        .find(|name| name != folder && name.eq_ignore_ascii_case(folder)))
}

/// The translation that is in the folder now.
fn read_published(folder: &Path) -> Result<Option<Source>, String> {
    if !exists(folder)? {
        return Ok(None);
    }
    let broken = |error: aurora_lang::Error| format!("{}: {error}", folder.display());
    let details =
        translation::read_details(&output::read(&folder.join(DETAILS_FILE))?).map_err(broken)?;
    let strings_file = folder.join(STRINGS_FILE);
    let strings = xml::read(STRINGS_FILE, &output::read(&strings_file)?).map_err(broken)?;
    Ok(Some(Source {
        details,
        strings,
        flag: read_flag(&folder.join(FLAG_FILE))?,
    }))
}

/// The flag of a published translation, or nothing when it has none, as those of Aurora 0.1
/// and 0.2 may.
fn read_flag(path: &Path) -> Result<Vec<u8>, String> {
    if !exists(path)? {
        return Ok(Vec::new());
    }
    output::read(path)
}

fn changed_details(published: &Source, source: &Source) -> Vec<&'static str> {
    let (old, new) = (&published.details, &source.details);
    [
        ("flag", published.flag != source.flag),
        ("language", old.language != new.language),
        ("displayName", old.display_name != new.display_name),
        ("code", old.code != new.code),
        ("credit", old.credit != new.credit),
        ("source", old.source != new.source),
        ("sameAsEnglish", old.same_as_english != new.same_as_english),
    ]
    .into_iter()
    .filter_map(|(name, is_changed)| is_changed.then_some(name))
    .collect()
}

/// How many texts were added, removed or worded differently.
fn differences(before: &Strings, after: &Strings) -> usize {
    let changed_or_added = after
        .iter()
        .filter(|(name, text)| before.get(*name) != Some(*text))
        .count();
    let removed = before
        .keys()
        .filter(|name| !after.contains_key(*name))
        .count();
    changed_or_added + removed
}

fn counts(measured: Completion, problems: &[Problem], changed: Option<usize>) -> ReceiveCounts {
    let count = |severity: Severity| {
        problems
            .iter()
            .filter(|problem| problem.severity == severity)
            .count()
    };
    ReceiveCounts {
        texts: measured.texts,
        translated: measured.translated,
        percent: measured.percent(),
        changed,
        errors: count(Severity::Error),
        warnings: count(Severity::Warning),
    }
}

/// Leaves only the marks on texts that are the English, sorted and each once.
fn tidy_marks(source: &mut Source, english: &Strings) {
    let Source {
        details, strings, ..
    } = source;
    let marks = &mut details.same_as_english;
    marks.retain(|name| {
        english.get(name).is_some_and(|original| {
            strings
                .get(name)
                .is_some_and(|text| completion::is_same(text, original))
        })
    });
    marks.sort();
    marks.dedup();
}

/// How much is done, with what is usually left in English counted from the translations as
/// they would be after this one is published.
fn measure(
    version_folder: &Path,
    folder: &str,
    source: &Source,
    english: &Strings,
) -> Result<Completion, String> {
    let others: Vec<PathBuf> = output::list(version_folder)?
        .into_iter()
        .filter(|path| path.is_dir() && output::name_of(path) != folder)
        .collect();
    let others = usual::read(&others);
    let published: Vec<&Strings> = others.iter().chain([&source.strings]).collect();
    let usually = completion::usually_same(english, &published)
        .into_iter()
        .collect();
    let marks = source.details.same_as_english.iter().cloned().collect();
    Ok(completion::measure(
        english,
        &source.strings,
        &marks,
        &usually,
    ))
}

/// Writes the three files. The texts keep the order they were published in and have the
/// line endings of the other translations, so that a change shows as one.
fn write(folder: &Path, source: &Source, published: Option<Strings>) -> Result<(), String> {
    let mut strings = Strings::new();
    for name in published.iter().flat_map(Strings::keys) {
        if let Some(text) = source.strings.get(name) {
            strings.insert(name.clone(), text.clone());
        }
    }
    for (name, text) in &source.strings {
        strings.insert(name.clone(), text.clone());
    }
    let mut details = serde_json::to_vec_pretty(&source.details)
        .map_err(|error| format!("{DETAILS_FILE}: cannot be written ({error})"))?;
    details.push(b'\n');

    let strings = xml::write(&strings).replace('\n', "\r\n");
    output::write(&folder.join(STRINGS_FILE), strings.as_bytes())?;
    output::write(&folder.join(DETAILS_FILE), &details)?;
    // A file without a picture would only look like a flag.
    if source.flag.is_empty() {
        return Ok(());
    }
    output::write(&folder.join(FLAG_FILE), &source.flag)
}
