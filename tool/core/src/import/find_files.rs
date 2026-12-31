//! Finds the translations in a file, which may be a zip file with several.

use super::ItemKind;
use super::found_file::FoundFile;
use crate::share::MAX_UNPACKED;
use crate::{
    DETAILS_FILE, DETAILS_SOURCE_FILE, Error, FLAG_FILE, FLAG_SOURCE_FILE, Result, STRINGS_FILE,
    zip_read, zip_salvage,
};

const PACK_START: &[u8] = b"XUIZ";
const TABLE_START: &[u8] = b"XUIS";
const ZIP_START: &[u8] = b"PK";
const RAR_START: &[u8] = b"Rar!";
const XML_STARTS: [&[u8]; 4] = [b"<", b"\xef\xbb\xbf<", b"\xff\xfe", b"\xfe\xff"];
/// The most bytes before the first `<` of an XML file.
const XML_LEAD: usize = 64;
const PACK_END: &str = ".xzp";
const TABLE_END: &str = ".xus";
const XML_END: &str = ".xml";
const RAR_END: &str = ".rar";
/// The two names of a table that stands for a whole translation.
const LOOSE_START: &str = "auroralang";
const MAIN_TABLE_NAME: &str = "aurora_strings.xus";
/// The most files of a zip file that are looked at.
const MAX_ENTRIES: usize = 200;
/// The most bytes that the files of a zip file take together.
const MAX_UNPACKED_TOTAL: usize = 16 * MAX_UNPACKED;
/// Where texts start in an XML file, also in one of two bytes for each letter.
const TEXT_STARTS: [&[u8]; 3] = [b"<data", b"<\0d\0a\0t\0a\0", b"\0<\0d\0a\0t\0a"];
/// What a Mac adds beside the files.
const MAC_FOLDER: &str = "__MACOSX";

/// The translations in `data`, and what the file itself had wrong.
pub(super) fn find(file: &str, data: &[u8]) -> Result<(Vec<FoundFile>, Vec<String>)> {
    if data.starts_with(RAR_START) {
        return Err(Error::Rar {
            file: file.to_string(),
        });
    }
    if data.starts_with(ZIP_START) {
        return in_zip(file, data);
    }
    let kind = if data.starts_with(PACK_START) {
        ItemKind::Pack
    } else if data.starts_with(TABLE_START) {
        ItemKind::Table
    } else if is_xml(data) {
        ItemKind::Xml
    } else {
        return Err(Error::NotOpenable {
            file: file.to_string(),
        });
    };
    let found = FoundFile {
        name: file.to_string(),
        kind,
        data: data.to_vec(),
        details: None,
        flag: None,
    };
    Ok((vec![found], Vec::new()))
}

fn is_xml(data: &[u8]) -> bool {
    XML_STARTS.iter().any(|start| data.starts_with(start))
        || data
            .iter()
            .take(XML_LEAD)
            .find(|byte| !byte.is_ascii_whitespace())
            == Some(&b'<')
}

/// The folder and the file name of a path as a zip file has it.
fn split(path: &str) -> (&str, &str) {
    path.rsplit_once('/').unwrap_or(("", path))
}

fn in_zip(file: &str, data: &[u8]) -> Result<(Vec<FoundFile>, Vec<String>)> {
    let mut notes = Vec::new();
    let mut files: Vec<(String, Vec<u8>)> = Vec::new();
    match zip_read::entries(data) {
        Ok(entries) => {
            if entries.len() > MAX_ENTRIES {
                notes.push(format!(
                    "{file}: it has {} files, and only the first {MAX_ENTRIES} were looked at.",
                    entries.len()
                ));
            }
            let mut room = MAX_UNPACKED_TOTAL;
            for entry in entries.iter().take(MAX_ENTRIES) {
                let path = String::from_utf8_lossy(entry.name).replace('\\', "/");
                if path.ends_with('/') {
                    continue;
                }
                match zip_read::unpack(data, entry, &path, MAX_UNPACKED.min(room)) {
                    Ok(content) => {
                        room -= content.len();
                        files.push((path, content));
                    }
                    Err(reason) => notes.push(format!("{file}: {path} was skipped, {reason}.")),
                }
            }
        }
        Err(reason) => {
            files = zip_salvage::files(data, MAX_UNPACKED, MAX_UNPACKED_TOTAL, MAX_ENTRIES);
            if files.is_empty() {
                return Err(Error::BadZip {
                    file: file.to_string(),
                    reason,
                });
            }
            notes.push(format!(
                "{file}: the zip file is damaged ({reason}), so only the files that could be read are used."
            ));
        }
    }
    files.retain(|(path, _)| !path.starts_with(MAC_FOLDER));
    files.sort_by(|left, right| left.0.cmp(&right.0));

    let beside = |folder: &str, wanted: &str| {
        files
            .iter()
            .find(|(path, _)| {
                let (other, name) = split(path);
                other == folder && name.eq_ignore_ascii_case(wanted)
            })
            .map(|(_, content)| content.clone())
    };
    let mut found = Vec::new();
    for (path, content) in &files {
        let (folder, name) = split(path);
        let lower = name.to_ascii_lowercase();
        let is_loose_name = lower.starts_with(LOOSE_START) || lower == MAIN_TABLE_NAME;
        let has_texts = || {
            TEXT_STARTS
                .iter()
                .any(|start| content.windows(start.len()).any(|part| part == *start))
        };
        let kind = if content.starts_with(PACK_START) || lower.ends_with(PACK_END) {
            ItemKind::Pack
        } else if lower.ends_with(TABLE_END) && is_loose_name {
            ItemKind::Table
        } else if lower == STRINGS_FILE && beside(folder, DETAILS_SOURCE_FILE).is_some() {
            ItemKind::Sources
        } else if lower.ends_with(XML_END) && has_texts() {
            ItemKind::Xml
        } else {
            let is_sidecar = [
                DETAILS_FILE,
                DETAILS_SOURCE_FILE,
                FLAG_FILE,
                FLAG_SOURCE_FILE,
            ]
            .iter()
            .any(|known| name.eq_ignore_ascii_case(known));
            if lower.ends_with(RAR_END) {
                notes.push(format!(
                    "{file}: {path} is a .rar file, which cannot be read here, so unpack it first."
                ));
            } else if !is_sidecar {
                notes.push(format!("{file}: the file \"{path}\" is not carried over."));
            }
            continue;
        };
        let details = match kind {
            ItemKind::Sources => beside(folder, DETAILS_SOURCE_FILE),
            _ => beside(folder, DETAILS_FILE),
        };
        let flag = beside(folder, FLAG_FILE).or_else(|| beside(folder, FLAG_SOURCE_FILE));
        found.push(FoundFile {
            name: path.clone(),
            kind,
            data: content.clone(),
            details,
            flag,
        });
    }
    if found.is_empty() {
        return Err(Error::NothingInZip {
            file: file.to_string(),
        });
    }
    Ok((found, notes))
}
