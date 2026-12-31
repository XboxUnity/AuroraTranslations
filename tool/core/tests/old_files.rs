//! Opens and builds every released pack and every shared file, where they are at hand.

use std::fs;
use std::path::{Path, PathBuf};

use aurora_lang::{Severity, Strings, check, import, pack, xml};

/// The kinds of file that hold a translation.
const ENDINGS: [&str; 4] = ["xzp", "xus", "xml", "zip"];
/// The English texts beside the translations are not translations.
const ENGLISH: &str = "en-us";

fn find(folder: &Path, found: &mut Vec<PathBuf>) {
    let entries =
        fs::read_dir(folder).unwrap_or_else(|error| panic!("{}: {error}", folder.display()));
    for entry in entries {
        let path = entry
            .unwrap_or_else(|error| panic!("{}: {error}", folder.display()))
            .path();
        if path.is_dir() {
            find(&path, found);
            continue;
        }
        let name = path.display().to_string().to_ascii_lowercase();
        if ENDINGS.iter().any(|end| name.ends_with(end)) && !name.contains(ENGLISH) {
            found.push(path);
        }
    }
}

fn english(version: &str) -> Option<Strings> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../translations")
        .join(version)
        .join("EN-US.xml");
    let data = fs::read(&path).ok()?;
    Some(xml::read("EN-US.xml", &data).unwrap_or_else(|error| panic!("{error}")))
}

#[test]
#[ignore = "needs old files, set AURORA_OLD to folders divided by \";\""]
fn every_old_file_opens_and_builds() {
    let folders = std::env::var("AURORA_OLD").expect("set AURORA_OLD");
    let mut found = Vec::new();
    for folder in folders.split(';') {
        find(Path::new(folder), &mut found);
    }
    found.sort();
    let mut opened_count = 0;
    let mut built = 0;
    let mut failed = Vec::new();
    for path in &found {
        let file = path.display().to_string();
        let data = fs::read(path).unwrap_or_else(|error| panic!("{file}: {error}"));
        let items = match import::list(&file, &data) {
            Ok(items) => items,
            Err(error) => {
                failed.push(error.to_string());
                continue;
            }
        };
        for (index, item) in items.iter().enumerate() {
            let version = item.version.clone().unwrap_or_default();
            let english = english(&version);
            let opened = match import::open(&file, &data, index, Some(&version), english.as_ref()) {
                Ok(opened) => opened,
                Err(error) => {
                    failed.push(error.to_string());
                    continue;
                }
            };
            opened_count += 1;
            let source = opened.source;
            // Reading whole packs both ways gives the same texts.
            if let Ok(strict) = pack::extract(&file, &data, english.as_ref()) {
                assert_eq!(strict.strings, source.strings, "{file}");
            }
            let errors: Vec<String> = english
                .as_ref()
                .map(|english| check::run_for_pack(&source, english, "x", &version))
                .unwrap_or_default()
                .into_iter()
                .filter(|problem| problem.severity == Severity::Error)
                .map(|problem| problem.message)
                .collect();
            let details = &source.details;
            println!(
                "{file} [{}]: {version}{} {} \"{}\" by \"{}\", {} texts, {} notes, {} errors",
                item.name.rsplit(['/', '\\']).next().unwrap_or_default(),
                if item.is_version_certain { "" } else { "?" },
                details.code,
                details.display_name,
                details.translator,
                source.strings.len(),
                opened.notes.len(),
                errors.len(),
            );
            for note in opened.notes.iter().take(3) {
                println!("    note: {note}");
            }
            for error in errors.iter().take(3) {
                println!("    error: {error}");
            }
            match pack::build(&source) {
                Ok(_) => built += 1,
                Err(error) => println!("    not built: {error}"),
            }
        }
    }
    println!(
        "{} files, {opened_count} translations opened, {built} built, {} failed",
        found.len(),
        failed.len()
    );
    assert!(failed.is_empty(), "{failed:#?}");
}
