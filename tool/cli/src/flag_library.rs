//! The flags of the translations in the translations folder.

use std::path::{Path, PathBuf};

use aurora_lang::flags::{self, FlagCandidate};

use crate::translation::{self, DETAILS_FILE, FLAG_FILE};
use crate::{library, output};

/// The flag that fits the language best, with the translation it is from.
pub fn find(
    translations: &Path,
    code: &str,
    version: &str,
) -> Result<Option<(String, Vec<u8>)>, String> {
    if !translations.is_dir() {
        return Ok(None);
    }
    let (versions, _) = library::scan(translations)?;
    let mut candidates = Vec::new();
    let mut found: Vec<(String, PathBuf)> = Vec::new();
    for listed in &versions {
        for folder in &listed.folders {
            let flag = folder.join(FLAG_FILE);
            let details = folder.join(DETAILS_FILE);
            if !flag.is_file() || !details.is_file() {
                continue;
            }
            // `check` is what reports a translation whose details cannot be read.
            match translation::read_details(&output::read(&details)?) {
                Ok(details) => {
                    candidates.push(FlagCandidate {
                        code: details.code,
                        version: listed.name.clone(),
                    });
                    let label = format!("{}/{}", listed.name, output::name_of(folder));
                    found.push((label, flag));
                }
                Err(error) => println!("Warning: {}: {error}", folder.display()),
            }
        }
    }
    let Some(index) = flags::pick(code, version, &candidates) else {
        return Ok(None);
    };
    let (label, path) = &found[index];
    Ok(Some((label.clone(), output::read(path)?)))
}
