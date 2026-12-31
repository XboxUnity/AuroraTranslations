//! What is usually left as the English, worked out from the published translations.

use std::collections::HashSet;
use std::path::PathBuf;

use aurora_lang::completion;
use aurora_lang::{Strings, xml};

use crate::output;
use crate::translation::{STRINGS_FILE, Translation};

/// From translations that are loaded already.
pub fn of_loaded(english: &Strings, loaded: &[Translation]) -> HashSet<String> {
    let strings: Vec<&Strings> = loaded
        .iter()
        .filter_map(|translation| translation.strings.as_ref())
        .collect();
    completion::usually_same(english, &strings)
        .into_iter()
        .collect()
}

/// The texts of the translations in `folders`. One that cannot be read is left out, and said
/// so.
pub fn read(folders: &[PathBuf]) -> Vec<Strings> {
    folders
        .iter()
        .filter_map(|folder| {
            let file = folder.join(STRINGS_FILE);
            let strings = output::read(&file).and_then(|data| {
                xml::read(&file.display().to_string(), &data).map_err(|error| error.to_string())
            });
            strings
                .inspect_err(|error| {
                    eprintln!("Not counted in what is usually left in English: {error}");
                })
                .ok()
        })
        .collect()
}
