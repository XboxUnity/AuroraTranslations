//! Finds the versions and translations in the translations folder.

use std::collections::HashSet;
use std::path::Path;

use crate::output;
use crate::version::{ENGLISH_FILE, Version};

/// Returns the versions in name order, and what is in the folder that should not be.
pub fn scan(translations: &Path) -> Result<(Vec<Version>, Vec<String>), String> {
    let mut versions = Vec::new();
    let mut problems = Vec::new();
    for path in output::list(translations)? {
        let name = output::name_of(&path);
        if !path.is_dir() || !Version::is_name(&name) {
            problems.push(format!(
                "{}: this does not belong here, only version folders such as 0.7 do",
                path.display()
            ));
            continue;
        }
        let mut version = match Version::load(translations, &name) {
            Ok(version) => version,
            Err(problem) => {
                problems.push(problem);
                continue;
            }
        };
        // The console does not tell upper and lower case apart in file names.
        let mut seen = HashSet::new();
        for folder in output::list(&path)? {
            let folder_name = output::name_of(&folder);
            if folder.is_dir() {
                if !seen.insert(folder_name.to_lowercase()) {
                    problems.push(format!(
                        "{}: another folder has this name in other letter case, so rename one",
                        folder.display()
                    ));
                }
                version.folders.push(folder);
            } else if folder_name != ENGLISH_FILE {
                problems.push(format!(
                    "{}: this stray file does not belong here, so move it into a translation folder or remove it",
                    folder.display()
                ));
            }
        }
        versions.push(version);
    }
    Ok((versions, problems))
}
