//! `aurora-lang publish`

use std::collections::BTreeSet;
use std::path::Path;

use aurora_lang::Details;
use aurora_lang::completion::{self, Completion};
use aurora_lang::pack::{file_extension, is_loose_table};
use aurora_lang::purpose::Purpose;
use serde_json::{Map, Value, json};

use crate::progress::Progress;
use crate::report::{self, counted};
use crate::translation::Translation;
use crate::version::{ENGLISH_FILE, Version};
use crate::{library, lists, output, staging, usual};

const VERSIONS_LIST: &str = "list.ini";
const WEB_LIST: &str = "translations.json";
/// How a base address may start.
const WEB_SCHEMES: [&str; 2] = ["http://", "https://"];

pub fn run(translations: &Path, folder: &Path, base_url: &str) -> Result<(), String> {
    let base = base_address(base_url)?;
    output::require_new_or_empty(folder)?;

    let mut progress = Progress::new(4);
    progress.step("Finding translations");
    let (versions, problems) = library::scan(translations)?;
    let total = versions.iter().map(|version| version.folders.len()).sum();
    if total == 0 && problems.is_empty() {
        return Err(format!(
            "{}: there are no translations, so nothing was published",
            translations.display()
        ));
    }

    // Everything is checked and built before anything is written.
    progress.step(&format!(
        "Checking and building {}",
        counted(total, "translation")
    ));
    let mut done = 0;
    let mut checked = Vec::new();
    for version in &versions {
        let mut loaded = Vec::new();
        for path in &version.folders {
            loaded.push(Translation::load(
                path,
                &version.name,
                &version.english,
                Purpose::Sharing,
            )?);
            done += 1;
            progress.packs(done, total);
        }
        checked.push(loaded);
    }

    let failed = checked
        .iter()
        .flatten()
        .any(|translation| translation.built.is_none());
    let reports: String = checked.iter().flatten().map(report::lines).collect();
    if failed || !problems.is_empty() {
        let outside: String = problems.iter().map(|line| format!("{line}\n")).collect();
        return Err(format!(
            "{outside}{reports}Nothing was published, fix the errors first."
        ));
    }
    print!("{reports}");

    staging::fill(folder, |staging| {
        write(staging, &base, &versions, &checked, &mut progress)
    })?;

    println!(
        "Done: {} in {} ({})",
        counted(total, "pack"),
        folder.display(),
        progress.elapsed()
    );
    Ok(())
}

/// Writes the packs, the English files and the lists.
fn write(
    folder: &Path,
    base: &str,
    versions: &[Version],
    checked: &[Vec<Translation>],
    progress: &mut Progress,
) -> Result<(), String> {
    let total = checked.iter().map(Vec::len).sum();
    progress.step("Writing packs");
    let mut listed = Vec::new();
    let mut web = Vec::new();
    let mut usually_by_version = Map::new();
    let mut done = 0;
    for (version, loaded) in versions.iter().zip(checked) {
        let name = version.name.as_str();
        output::write(&folder.join(name).join(ENGLISH_FILE), &version.english_file)?;
        let mut packs: Vec<(&str, &Details, usize)> = Vec::new();
        let usually = usual::of_loaded(&version.english, loaded);
        let sorted: BTreeSet<&String> = usually.iter().collect();
        usually_by_version.insert(name.to_string(), json!(sorted));
        let mut built: Vec<(&Translation, &Details, &[u8])> = loaded
            .iter()
            .filter_map(|translation| {
                let (details, data) = translation.built.as_ref()?;
                Some((translation, details, data.as_slice()))
            })
            .collect();
        built.sort_by(|left, right| {
            (&left.1.language, &left.0.folder).cmp(&(&right.1.language, &right.0.folder))
        });
        for (translation, details, data) in built {
            let file = format!("{}{}", translation.folder, file_extension(name));
            output::write(&folder.join(name).join(&file), data)?;
            done += 1;
            progress.packs(done, total);
            let strings = translation.strings.clone().unwrap_or_default();
            let measured =
                completion::measure(&version.english, &strings, &translation.marks, &usually);
            packs.push((&translation.folder, details, measured.percent()));
            web.push(web_entry(
                name,
                &translation.folder,
                &file,
                details,
                measured,
            )?);
        }
        // The lists are for the script on the console, which only installs packs.
        if !packs.is_empty() && !is_loose_table(name) {
            listed.push((name, lists::packs(base, name, &packs)));
        }
    }

    progress.step("Writing lists");
    let mut names = Vec::new();
    for (name, list) in &listed {
        output::write(&folder.join(format!("{name}.ini")), list.as_bytes())?;
        names.push(*name);
    }
    output::write(
        &folder.join(VERSIONS_LIST),
        lists::versions(base, &names).as_bytes(),
    )?;
    let known: Vec<&str> = versions
        .iter()
        .map(|version| version.name.as_str())
        .collect();
    let web = json!({
        "versions": known,
        "usuallySame": usually_by_version,
        "translations": web,
    });
    let web = serde_json::to_vec_pretty(&web)
        .map_err(|error| format!("{WEB_LIST}: cannot be written ({error})"))?;
    output::write(&folder.join(WEB_LIST), &web)
}

/// The address with one slash at the end.
fn base_address(address: &str) -> Result<String, String> {
    let trimmed = address.trim_end_matches('/');
    let lower = address.to_ascii_lowercase();
    let is_web = WEB_SCHEMES.iter().any(|scheme| {
        lower
            .strip_prefix(scheme)
            .is_some_and(|rest| !rest.is_empty() && !rest.starts_with('/'))
    });
    if !is_web {
        return Err(format!(
            "\"{address}\" cannot be used as the base address, give a web address that starts with http:// or https://"
        ));
    }
    // The address is written into INI files, where these would break a line or start a comment.
    let fits = |character: char| character.is_ascii_graphic() && character != ';';
    if !trimmed.chars().all(fits) {
        return Err(format!(
            "\"{address}\" cannot be used as the base address, give one without spaces, \";\" or accented letters"
        ));
    }
    Ok(format!("{trimmed}/"))
}

fn web_entry(
    version: &str,
    folder: &str,
    file: &str,
    details: &Details,
    measured: Completion,
) -> Result<Value, String> {
    let details = serde_json::to_value(details)
        .map_err(|error| format!("{WEB_LIST}: cannot be written ({error})"))?;
    Ok(json!({
        "version": version,
        "folder": folder,
        "file": file,
        "details": details,
        "texts": measured.texts,
        "translated": measured.translated,
    }))
}
