//! Aurora 0.1 and 0.2: the main table on its own, in Aurora's folder, instead of a pack.
//! Its details are only in its texts.

use crate::version_rules::{self, CONSOLE_LANGUAGES};
use crate::zip_entry::ZipEntry;
use crate::{Details, Error, Result, Row, Table, shape, table, zip_read, zip_write};

/// How a text table starts, and how a zip file does.
const TABLE_START: &[u8] = b"XUIS";
const ZIP_START: &[u8] = b"PK";
/// The name of the file that Aurora opens, with its language code in two places.
const FILE_START: &str = "AuroraLang[";
const FILE_END: &str = "].xus";
/// Where that file lies below Aurora's folder.
const FOLDER: &str = "Media/Locales";
/// The largest table that is read from a zip file.
const MAX_TABLE: usize = 1024 * 1024;
/// The rows that tell what the file is, which follow each other in name order.
const ID_ROW: usize = 0;
const TEXT_ROW: usize = 1;
const VERSION_ROW: usize = 3;
const DETAIL_ROWS: usize = 4;
/// The most letters of each part of a language code.
const MAX_CODE_PART: usize = 4;

/// Whether the data is a table on its own or a zip file with one, rather than a pack.
pub(crate) fn is_loose(data: &[u8]) -> bool {
    data.starts_with(TABLE_START) || data.starts_with(ZIP_START)
}

/// The zip file to unpack in Aurora's folder, with `table` where Aurora looks for it.
pub(crate) fn write(details: &Details, table: &[u8]) -> Result<Vec<u8>> {
    let file = file_name(&details.code, &details.version)?;
    let code = console_code(&details.code, &details.version)?.to_uppercase();
    let name = format!("{FOLDER}/{code}/{file}");
    zip_write::write(&[(&name, table)]).ok_or(Error::TooLargeForZip)
}

/// The name of the file that Aurora opens for `code`.
pub(crate) fn file_name(code: &str, version: &str) -> Result<String> {
    let code = console_code(code, version)?.to_uppercase();
    Ok(format!("{FILE_START}{code}{FILE_END}"))
}

/// The language that Aurora asks for which `code` is.
pub(crate) fn console_code(code: &str, version: &str) -> Result<&'static str> {
    CONSOLE_LANGUAGES
        .into_iter()
        .find(|known| known.eq_ignore_ascii_case(code))
        .ok_or_else(|| Error::UnknownConsoleLanguage {
            code: code.to_string(),
            version: version.to_string(),
            codes: CONSOLE_LANGUAGES.join(", "),
        })
}

/// The table of a zip file, or the data itself when it already is one.
pub(crate) fn table_data(file: &str, data: &[u8]) -> Result<Vec<u8>> {
    if !data.starts_with(ZIP_START) {
        return Ok(data.to_vec());
    }
    let bad = |reason: String| Error::BadZip {
        file: file.to_string(),
        reason,
    };
    let entries = zip_read::entries(data).map_err(bad)?;
    let mut found = entries.iter().filter(|entry| is_table(entry));
    match (found.next(), found.next()) {
        (Some(entry), None) => zip_read::unpack(data, entry, &shown(entry), MAX_TABLE).map_err(bad),
        (Some(first), Some(second)) => Err(Error::TwoInZip {
            file: file.to_string(),
            name: "language file",
            first: shown(first),
            second: shown(second),
        }),
        (None, _) => Err(Error::NoTableInZip {
            file: file.to_string(),
        }),
    }
}

/// The other files of a zip file, which are not read.
pub(crate) fn left_out(file: &str, data: &[u8]) -> Result<Vec<String>> {
    if !data.starts_with(ZIP_START) {
        return Ok(Vec::new());
    }
    let entries = zip_read::entries(data).map_err(|reason| Error::BadZip {
        file: file.to_string(),
        reason,
    })?;
    Ok(entries
        .iter()
        .filter(|entry| !is_table(entry))
        .map(shown)
        // Folders are listed with a slash at the end.
        .filter(|name| !name.ends_with('/'))
        .collect())
}

/// The name of an entry, with the slashes that some tools on Windows write the other way.
fn shown(entry: &ZipEntry<'_>) -> String {
    String::from_utf8_lossy(entry.name).replace('\\', "/")
}

fn is_table(entry: &ZipEntry<'_>) -> bool {
    let path = shown(entry);
    let name = path
        .rsplit('/')
        .next()
        .unwrap_or_default()
        .to_ascii_lowercase();
    name.starts_with(&FILE_START.to_ascii_lowercase()) && name.ends_with(FILE_END)
}

/// Reads the table of a loose file, which has no names.
pub(crate) fn read_table(file: &str, data: &[u8]) -> Result<Table> {
    let read = table::read(file, &table_data(file, data)?)?;
    if read.has_names {
        return Err(Error::NotLooseTable {
            file: file.to_string(),
        });
    }
    Ok(read)
}

/// The details that the texts of a loose table give. The translator is only named inside a
/// sentence and there is no flag, so both are left to be filled in.
///
/// Without the English names a row is only known by its neighbours: the language code, the
/// language's name, the credit and the version follow each other.
pub(crate) fn details(file: &str, rows: &[Row]) -> Result<Details> {
    let mut found = rows.windows(DETAIL_ROWS).filter(|window| {
        let version = version_rules::version_of_text(&window[VERSION_ROW].value);
        version_rules::is_loose_table(version) && is_code(&window[ID_ROW].value)
    });
    let (Some(window), None) = (found.next(), found.next()) else {
        return Err(Error::NotLooseTable {
            file: file.to_string(),
        });
    };
    let code = window[ID_ROW].value.trim().to_string();
    // Nothing says that Hebrew was turned, and Aurora 0.1 and 0.2 never ask for it.
    let is_hebrew_turned = false;
    Ok(Details {
        language: crate::pack::language_name(&code),
        display_name: shape::undraw(&window[TEXT_ROW].value, is_hebrew_turned),
        code,
        translator: String::new(),
        credit: None,
        version: version_rules::version_of_text(&window[VERSION_ROW].value).to_string(),
        source: None,
        same_as_english: Vec::new(),
    })
}

/// Whether a text looks like a language code such as `sv-SE`.
fn is_code(text: &str) -> bool {
    let parts: Vec<&str> = text.trim().split('-').collect();
    parts.len() == 2
        && parts.iter().all(|part| {
            (2..=MAX_CODE_PART).contains(&part.len())
                && part.bytes().all(|byte| byte.is_ascii_alphabetic())
        })
}
