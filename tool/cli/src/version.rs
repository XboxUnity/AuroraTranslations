use std::path::{Path, PathBuf};

use aurora_lang::{Strings, is_version, xml};

use crate::output;

pub const ENGLISH_FILE: &str = "EN-US.xml";

/// One Aurora version in the translations folder.
pub struct Version {
    /// `0.7`
    pub name: String,
    /// The English file as it is, to be published.
    pub english_file: Vec<u8>,
    pub english: Strings,
    /// The translation folders for this version.
    pub folders: Vec<PathBuf>,
}

impl Version {
    /// Reads the English texts of a version. The folders are left empty.
    pub fn load(translations: &Path, name: &str) -> Result<Self, String> {
        let path = translations.join(name).join(ENGLISH_FILE);
        let english_file = output::read(&path).map_err(|error| {
            format!(
                "There are no English texts for Aurora {name}, point --translations to the folder that has them. {error}"
            )
        })?;
        let english = xml::read(&path.display().to_string(), &english_file)
            .map_err(|error| error.to_string())?;
        Ok(Self {
            name: name.to_string(),
            english_file,
            english,
            folders: Vec::new(),
        })
    }

    /// Whether a folder name or a pack's version looks like a version, such as `0.7`.
    pub fn is_name(name: &str) -> bool {
        is_version(name)
    }
}
