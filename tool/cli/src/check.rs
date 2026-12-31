//! `aurora-lang check`

use std::collections::HashSet;
use std::path::Path;

use aurora_lang::Strings;
use aurora_lang::completion;
use aurora_lang::purpose::Purpose;

use crate::progress::Progress;
use crate::report::{self, counted};
use crate::translation::Translation;
use crate::{build, library, usual};

/// Checks one folder, or every translation without one.
pub fn run(translations: &Path, folder: Option<&Path>) -> Result<(), String> {
    match folder {
        Some(folder) => one(translations, folder),
        None => all(translations),
    }
}

fn one(translations: &Path, folder: &Path) -> Result<(), String> {
    let mut progress = Progress::new(1);
    progress.step(&format!("Checking {}", folder.display()));
    let translation = build::load(translations, folder, Purpose::Sharing)?;
    print!("{}", report::lines(&translation));
    let (versions, _) = library::scan(translations)?;
    if let Some(version) = versions
        .iter()
        .find(|version| version.name == translation.version)
    {
        let published = usual::read(&version.folders);
        let published: Vec<&Strings> = published.iter().collect();
        let usually = completion::usually_same(&version.english, &published)
            .into_iter()
            .collect();
        print_completion(&translation, &version.english, &usually);
    }
    if translation.errors() > 0 {
        return Err(format!(
            "{} must be fixed.",
            counted(translation.errors(), "error")
        ));
    }
    println!("No errors ({})", progress.elapsed());
    Ok(())
}

fn all(translations: &Path) -> Result<(), String> {
    let mut progress = Progress::new(2);
    progress.step("Finding translations");
    let (versions, problems) = library::scan(translations)?;
    let total = versions.iter().map(|version| version.folders.len()).sum();

    progress.step(&format!("Checking {}", counted(total, "translation")));
    let mut done = 0;
    let mut checked = Vec::new();
    for version in &versions {
        let mut loaded = Vec::new();
        for folder in &version.folders {
            loaded.push(Translation::load(
                folder,
                &version.name,
                &version.english,
                Purpose::Sharing,
            )?);
            done += 1;
            progress.packs(done, total);
        }
        checked.push((version, loaded));
    }

    for problem in &problems {
        println!("{problem}");
    }
    for translation in checked.iter().flat_map(|(_, loaded)| loaded) {
        print!("{}", report::lines(translation));
    }
    for (version, loaded) in &checked {
        let usually = usual::of_loaded(&version.english, loaded);
        for translation in loaded {
            print_completion(translation, &version.english, &usually);
        }
    }
    let failed = checked
        .iter()
        .flat_map(|(_, loaded)| loaded)
        .filter(|translation| translation.errors() > 0)
        .count();
    if failed > 0 || !problems.is_empty() {
        return Err(format!(
            "{} with errors and {} outside them must be fixed.",
            counted(failed, "translation"),
            counted(problems.len(), "problem")
        ));
    }
    println!("No errors ({})", progress.elapsed());
    Ok(())
}

/// One line with how much is done, for a translation whose texts can be read.
fn print_completion(translation: &Translation, english: &Strings, usually: &HashSet<String>) {
    let Some(strings) = &translation.strings else {
        return;
    };
    let measured = completion::measure(english, strings, &translation.marks, usually);
    println!("{}: {}", translation.label, report::completion(measured));
}
