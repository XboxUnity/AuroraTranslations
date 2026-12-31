//! `aurora-lang extract`

use std::path::Path;

use aurora_lang::import::{self, OpenItem};
use aurora_lang::pack::is_loose_table;
use aurora_lang::{Error, Strings, flags, xml};

use crate::progress::Progress;
use crate::translation::{DETAILS_FILE, FLAG_FILE, STRINGS_FILE};
use crate::version::{ENGLISH_FILE, Version};
use crate::{flag_library, output};

pub fn run(
    translations: &Path,
    pack_path: &Path,
    folder: &Path,
    version: Option<&str>,
    pick: Option<usize>,
) -> Result<(), String> {
    output::require_new_or_empty(folder)?;
    let mut progress = Progress::new(2);
    progress.step(&format!("Reading {}", pack_path.display()));
    let file = pack_path.display().to_string();
    let data = output::read(pack_path)?;
    let named = |error: Error| error.for_pack(&file);

    let items = import::list(&file, &data).map_err(named)?;
    let index = chosen(&file, &items, pick)?;
    let version = match version.or(items[index].version.as_deref()) {
        Some(version) => version.to_string(),
        None => {
            return Err(format!(
                "{} Choose it with --for, such as --for 0.7.",
                named(Error::VersionNeeded { file: file.clone() })
            ));
        }
    };
    if !items[index].is_version_certain {
        println!(
            "Warning: {file} does not say which Aurora version it is for, it was taken for {version}. Choose another with --for."
        );
    }
    let english_path = translations.join(&version).join(ENGLISH_FILE);
    // The version may come from the file, so it is only used in a path when it is a plain one.
    let english = if Version::is_name(&version) && english_path.is_file() {
        Some(Version::load(translations, &version)?.english)
    } else {
        None
    };
    let opened =
        import::open(&file, &data, index, Some(&version), english.as_ref()).map_err(|error| {
            if english.is_none() && matches!(error, Error::NamelessTexts { .. }) {
                return format!(
                    "{} Point --translations to the folder that has {version}/{ENGLISH_FILE}.",
                    named(error)
                );
            }
            named(error)
        })?;
    let mut source = opened.source;
    let mut notes = opened.notes;
    // Aurora 0.1 and 0.2 show no flags.
    if !is_loose_table(&version) && !flags::is_usable(&source.flag) {
        match flag_library::find(translations, &source.details.code, &version)? {
            Some((label, flag)) => {
                source.flag = flag;
                notes.push(format!(
                    "{file}: it has no usable flag, so {FLAG_FILE} is the one of {label}. Replace it if another fits better."
                ));
            }
            None => notes.push(format!(
                "{file} has no usable flag, so add {FLAG_FILE}, such as the one of the same language from another translation."
            )),
        }
    }

    progress.step(&format!("Writing {}", folder.display()));
    let strings = xml::write(&source.strings);
    let changed = changed_texts(&source.strings, strings.as_bytes())?;
    let mut details = serde_json::to_vec_pretty(&source.details)
        .map_err(|error| format!("{DETAILS_FILE}: cannot be written ({error})"))?;
    details.push(b'\n');
    output::write(&folder.join(STRINGS_FILE), strings.as_bytes())?;
    output::write(&folder.join(DETAILS_FILE), &details)?;
    // Aurora 0.1 and 0.2 have no flag, and a file without a picture would only look like one.
    if !source.flag.is_empty() {
        output::write(&folder.join(FLAG_FILE), &source.flag)?;
    }

    for note in notes {
        println!("Warning: {note}");
    }
    for name in changed {
        println!(
            "Warning: \"{name}\" has characters that {STRINGS_FILE} cannot hold, so they were replaced."
        );
    }
    if source.details.translator.is_empty() {
        println!(
            "Warning: the translator cannot be read from {file}, so fill in the translator in {DETAILS_FILE}."
        );
    }
    if !source.details.translator.is_ascii() {
        println!(
            "Warning: write the translator in {DETAILS_FILE} with plain English letters, the download list cannot show \"{}\".",
            source.details.translator
        );
    }
    println!("Done ({})", progress.elapsed());
    Ok(())
}

/// The translation to take, as `pick` says, when the file has more than one.
fn chosen(file: &str, items: &[OpenItem], pick: Option<usize>) -> Result<usize, String> {
    let listed = || {
        items
            .iter()
            .zip(1..)
            .map(|(item, number): (&OpenItem, usize)| {
                let version = item.version.as_deref().unwrap_or("unknown");
                format!("\n  {number}. {} (Aurora {version})", item.name)
            })
            .collect::<String>()
    };
    match pick {
        Some(number) if (1..=items.len()).contains(&number) => Ok(number - 1),
        Some(number) => Err(format!(
            "{file}: there is no translation number {number} in it, it has:{}",
            listed()
        )),
        None if items.len() == 1 => Ok(0),
        None => Err(format!(
            "{file}: it has more than one translation, so choose one with --pick and its number:{}",
            listed()
        )),
    }
}

/// The texts that read back from `written` differently, apart from how lines end.
fn changed_texts(texts: &Strings, written: &[u8]) -> Result<Vec<String>, String> {
    let read = xml::read(STRINGS_FILE, written).map_err(|error| error.to_string())?;
    let lines = |text: &str| text.replace("\r\n", "\n").replace('\r', "\n");
    Ok(texts
        .iter()
        .filter(|(name, value)| read.get(*name).map(|found| lines(found)) != Some(lines(value)))
        .map(|(name, _)| name.clone())
        .collect())
}
