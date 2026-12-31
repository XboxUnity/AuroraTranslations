//! `aurora-lang build`

use std::path::Path;

use aurora_lang::MAX_FILE_NAME;
use aurora_lang::pack::{self, is_loose_table};
use aurora_lang::purpose::Purpose;

use crate::output;
use crate::output_form::OutputForm;
use crate::progress::Progress;
use crate::report;
use crate::translation::Translation;
use crate::version::Version;

const PACK_ENDING: &str = "xzp";
const TABLE_ENDING: &str = "xus";
const ZIP_ENDING: &str = "zip";

pub fn run(translations: &Path, folder: &Path, output_path: &Path) -> Result<(), String> {
    let mut progress = Progress::new(2);
    progress.step(&format!("Checking {}", folder.display()));
    let translation = load(translations, folder, Purpose::Building)?;
    let form = output_form(&translation.version, output_path)?;
    let Some((_, built)) = &translation.built else {
        return Err(format!(
            "{}No pack was built, fix the errors first.",
            report::lines(&translation)
        ));
    };
    print!("{}", report::lines(&translation));

    let table;
    let data = match form {
        OutputForm::Table => {
            table = pack::plain_table(built).map_err(|error| error.to_string())?;
            &table
        }
        OutputForm::AsBuilt => built,
    };
    let name = output::name_of(output_path);
    if name.chars().count() > MAX_FILE_NAME {
        println!(
            "Warning: the console only holds file names of up to {MAX_FILE_NAME} characters, so give {name} a shorter name before copying it."
        );
    }
    progress.step(&format!("Writing {}", output_path.display()));
    output::write(output_path, data)?;
    println!("Done ({})", progress.elapsed());
    Ok(())
}

/// What the ending of the output file asks for. Refuses endings that Aurora of this version
/// does not load.
fn output_form(version: &str, output_path: &Path) -> Result<OutputForm, String> {
    let ends_in = |wanted: &str| {
        output_path
            .extension()
            .is_some_and(|ending| ending.eq_ignore_ascii_case(wanted))
    };
    if is_loose_table(version) {
        if ends_in(TABLE_ENDING) {
            return Ok(OutputForm::Table);
        }
        if ends_in(ZIP_ENDING) {
            return Ok(OutputForm::AsBuilt);
        }
        return Err(format!(
            "{}: Aurora {version} loads a .{TABLE_ENDING} file, so give the output that ending, or .{ZIP_ENDING} for a zip to unpack in Aurora's folder.",
            output_path.display()
        ));
    }
    if ends_in(PACK_ENDING) {
        return Ok(OutputForm::AsBuilt);
    }
    Err(format!(
        "{}: Aurora {version} only loads an .{PACK_ENDING} pack, so give the output that ending.",
        output_path.display()
    ))
}

/// Checks and builds one translation folder, wherever it is.
pub fn load(translations: &Path, folder: &Path, purpose: Purpose) -> Result<Translation, String> {
    if !folder.is_dir() {
        return Err(format!(
            "{}: there is no such translation folder",
            folder.display()
        ));
    }
    // A full path has a folder name and a parent even when given as ".".
    let folder = std::path::absolute(folder)
        .map_err(|error| format!("{}: cannot be read ({error})", folder.display()))?;
    let version = Version::load(translations, &Translation::version_of(&folder)?)?;
    Translation::load(&folder, &version.name, &version.english, purpose)
}
