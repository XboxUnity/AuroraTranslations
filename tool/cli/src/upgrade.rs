//! `aurora-lang upgrade`

use std::path::Path;

use aurora_lang::upgrade::{self, SuggestionKind, Upgraded};
use aurora_lang::{Source, Strings, completion, xml};

use crate::output;
use crate::progress::Progress;
use crate::translation::{DETAILS_FILE, FLAG_FILE, STRINGS_FILE, Translation, read_details};
use crate::version::Version;

pub fn run(
    translations: &Path,
    folder: &Path,
    new_version: &str,
    new_folder: &Path,
    is_separate: bool,
) -> Result<(), String> {
    output::require_new_or_empty(new_folder)?;
    if !Version::is_name(new_version) {
        return Err(format!(
            "\"{new_version}\" is not a version such as 0.7, give one with --to."
        ));
    }
    let mut progress = Progress::new(2);
    progress.step(&format!("Upgrading {}", folder.display()));
    // A full path has a folder name and a parent even when given as ".".
    let folder = std::path::absolute(folder)
        .map_err(|error| format!("{}: cannot be read ({error})", folder.display()))?;
    let mut old = source(&folder)?;
    old.details.version = Translation::version_of(&folder)?;
    let old_english = Version::load(translations, &old.details.version)?.english;
    let new_english = Version::load(translations, new_version)?.english;
    let existing = existing(translations, new_version, &old)?;

    if let Some((path, found)) = &existing {
        let done = completion::measure(
            &new_english,
            &found.strings,
            &found.details.same_as_english.iter().cloned().collect(),
            &Default::default(),
        );
        println!(
            "There is already a translation for Aurora {new_version} in {}, {}% done.",
            path.display(),
            done.percent()
        );
        if is_separate {
            println!("A separate copy is made, as --separate asks.");
        } else {
            println!(
                "Only its missing texts are filled in, in the new folder. Use --separate for a separate copy."
            );
        }
    }
    let to_fill = existing
        .as_ref()
        .filter(|_| !is_separate)
        .map(|(_, source)| source);
    let result = upgrade::run(&old, &old_english, &new_english, new_version, to_fill)
        .map_err(|error| error.to_string())?;
    report(&result);

    progress.step(&format!("Writing {}", new_folder.display()));
    let mut details = serde_json::to_vec_pretty(&result.source.details)
        .map_err(|error| format!("{DETAILS_FILE}: cannot be written ({error})"))?;
    details.push(b'\n');
    let strings = xml::write(&result.source.strings);
    output::write(&new_folder.join(STRINGS_FILE), strings.as_bytes())?;
    output::write(&new_folder.join(DETAILS_FILE), &details)?;
    if !result.source.flag.is_empty() {
        output::write(&new_folder.join(FLAG_FILE), &result.source.flag)?;
    }
    println!("Done ({})", progress.elapsed());
    Ok(())
}

/// The three files of a translation folder. A missing flag is left out.
fn source(folder: &Path) -> Result<Source, String> {
    let details_file = folder.join(DETAILS_FILE);
    let details = read_details(&output::read(&details_file)?)
        .map_err(|error| format!("{}: {error}", details_file.display()))?;
    let strings = strings(&folder.join(STRINGS_FILE))?;
    let flag_file = folder.join(FLAG_FILE);
    let flag = if flag_file.is_file() {
        output::read(&flag_file)?
    } else {
        Vec::new()
    };
    Ok(Source {
        details,
        strings,
        flag,
    })
}

fn strings(path: &Path) -> Result<Strings, String> {
    xml::read(&path.display().to_string(), &output::read(path)?).map_err(|error| error.to_string())
}

/// The same name, however its letters are cased.
fn is_same_name(one: &str, other: &str) -> bool {
    one.trim().to_lowercase() == other.trim().to_lowercase()
}

/// The translation of the same language by the same translator for the new version.
fn existing(
    translations: &Path,
    version: &str,
    old: &Source,
) -> Result<Option<(std::path::PathBuf, Source)>, String> {
    for path in output::list(&translations.join(version))? {
        if !path.join(DETAILS_FILE).is_file() {
            continue;
        }
        let found = match source(&path) {
            Ok(found) => found,
            Err(problem) => {
                eprintln!("Skipped while looking for one to fill in: {problem}");
                continue;
            }
        };
        if found.details.code.eq_ignore_ascii_case(&old.details.code)
            && is_same_name(&found.details.translator, &old.details.translator)
        {
            return Ok(Some((path, found)));
        }
    }
    Ok(None)
}

fn report(result: &Upgraded) {
    let summary = result.summary;
    println!(
        "Carried over: {}. Changed: {}. New: {}. Translated in several ways: {}. Cannot be used: {}. Dropped: {}.",
        summary.carried,
        summary.changed,
        summary.new,
        summary.several_ways,
        summary.unusable,
        summary.dropped
    );
    println!(
        "The new translation starts {}% done, {} of {} texts.",
        summary.percent, summary.translated, summary.texts
    );
    for suggestion in &result.suggestions {
        let reason = match suggestion.kind {
            SuggestionKind::Changed => "the English changed",
            SuggestionKind::SeveralWays => "translated in several ways",
            SuggestionKind::NotUsable => "the old translation cannot be used",
        };
        println!("To do: {} ({reason})", suggestion.name);
        if let Some(english) = &suggestion.old_english {
            println!("  old English: {english:?}");
        }
        for text in &suggestion.texts {
            println!("  old translation: {text:?}");
        }
    }
    for gone in &result.left_out {
        println!("Dropped: {}", gone.name);
        println!("  old English: {:?}", gone.english);
        if let Some(text) = &gone.text {
            println!("  old translation: {text:?}");
        }
    }
}
