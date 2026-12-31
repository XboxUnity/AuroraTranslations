use std::collections::HashSet;
use std::path::Path;

use aurora_lang::purpose::Purpose;
use aurora_lang::{
    Details, Error, Problem, Severity, Source, Strings, VERSION_TEXT, check, pack, xml,
};

use crate::output;
use crate::version::Version;

pub const STRINGS_FILE: &str = "strings.xml";
pub const DETAILS_FILE: &str = "details.json";
pub const FLAG_FILE: &str = "flag.png";
const BYTE_ORDER_MARK: &[u8] = b"\xef\xbb\xbf";

/// A translation folder after checking it.
pub struct Translation {
    /// `0.7/sv-SE_Sopor`
    pub label: String,
    /// `sv-SE_Sopor`
    pub folder: String,
    /// `0.7`
    pub version: String,
    /// The texts of `strings.xml`, when it can be read.
    pub strings: Option<Strings>,
    /// The texts marked as the same as the English.
    pub marks: HashSet<String>,
    pub problems: Vec<Problem>,
    /// The texts that are missing from `strings.xml`.
    pub missing: HashSet<String>,
    /// The details and the built pack, when there are no errors.
    pub built: Option<(Details, Vec<u8>)>,
}

impl Translation {
    /// Reads, checks and builds a translation folder, for what `purpose` says.
    pub fn load(
        path: &Path,
        folder_version: &str,
        english: &Strings,
        purpose: Purpose,
    ) -> Result<Self, String> {
        let folder = output::name_of(path);
        let mut translation = Self {
            label: format!("{folder_version}/{folder}"),
            folder,
            version: folder_version.to_string(),
            strings: None,
            marks: HashSet::new(),
            problems: Vec::new(),
            missing: HashSet::new(),
            built: None,
        };

        for entry in output::list(path)? {
            let name = output::name_of(&entry);
            if ![STRINGS_FILE, DETAILS_FILE, FLAG_FILE].contains(&name.as_str()) {
                translation.fail(format!(
                    "{name} does not belong in a translation folder, which holds only {STRINGS_FILE}, {DETAILS_FILE} and {FLAG_FILE}, so remove it."
                ));
            }
        }

        let details = translation
            .read_file(path, DETAILS_FILE)
            .and_then(|data| translation.keep(read_details(&data)));
        let strings = translation
            .read_file(path, STRINGS_FILE)
            .and_then(|data| translation.keep(xml::read(STRINGS_FILE, &data)));
        // The check says what a missing flag means.
        let flag_path = path.join(FLAG_FILE);
        let flag = if flag_path.is_file() {
            translation.read_file(path, FLAG_FILE)
        } else {
            Some(Vec::new())
        };
        // Counted even when something else is wrong.
        translation.strings.clone_from(&strings);
        if let Some(details) = &details {
            translation.marks = details.same_as_english.iter().cloned().collect();
        }
        let (Some(details), Some(strings), Some(flag)) = (details, strings, flag) else {
            return Ok(translation);
        };

        let source = Source {
            details,
            strings,
            flag,
        };
        translation.check(purpose, &source, english, folder_version);
        if translation.errors() == 0
            && let Some(data) = translation.keep(pack::build(&source))
        {
            translation.built = Some((source.details, data));
        }
        Ok(translation)
    }

    /// The version a translation folder is for: that of the folder it is in, or else the one
    /// its details give.
    pub fn version_of(path: &Path) -> Result<String, String> {
        let parent = path.parent().map(output::name_of).unwrap_or_default();
        if Version::is_name(&parent) {
            return Ok(parent);
        }
        let file = path.join(DETAILS_FILE);
        let details = read_details(&output::read(&file)?)
            .map_err(|error| format!("{}: {error}", path.display()))?;
        if Version::is_name(&details.version) {
            return Ok(details.version);
        }
        Err(format!(
            "{}: the version \"{}\" is not a version such as 0.7",
            file.display(),
            details.version
        ))
    }

    pub fn errors(&self) -> usize {
        self.count(Severity::Error)
    }

    pub fn warnings(&self) -> usize {
        self.count(Severity::Warning)
    }

    fn count(&self, severity: Severity) -> usize {
        self.problems
            .iter()
            .filter(|problem| problem.severity == severity)
            .count()
    }

    fn check(
        &mut self,
        purpose: Purpose,
        source: &Source,
        english: &Strings,
        folder_version: &str,
    ) {
        self.problems.extend(check::run_as(
            purpose,
            source,
            english,
            &self.folder,
            folder_version,
        ));

        self.missing = english
            .keys()
            .filter(|name| *name != VERSION_TEXT && !source.strings.contains_key(*name))
            .cloned()
            .collect();
    }

    fn read_file(&mut self, folder: &Path, name: &str) -> Option<Vec<u8>> {
        let path = folder.join(name);
        if !path.is_file() {
            self.fail(format!("{name} is missing, so add it to the folder."));
            return None;
        }
        match output::read(&path) {
            Ok(data) => Some(data),
            Err(problem) => {
                self.fail(problem);
                None
            }
        }
    }

    /// Keeps the value, or records why there is none.
    fn keep<T>(&mut self, result: Result<T, Error>) -> Option<T> {
        match result {
            Ok(value) => Some(value),
            Err(error) => {
                self.fail(error.to_string());
                None
            }
        }
    }

    fn fail(&mut self, message: String) {
        self.problems.push(Problem {
            severity: Severity::Error,
            message,
            text: None,
        });
    }
}

pub fn read_details(data: &[u8]) -> Result<Details, Error> {
    let data = data.strip_prefix(BYTE_ORDER_MARK).unwrap_or(data);
    serde_json::from_slice(data).map_err(|error| Error::BadDetails {
        file: DETAILS_FILE.to_string(),
        reason: error.to_string(),
    })
}
