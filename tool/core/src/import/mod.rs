//! Opens whatever people shared: packs, the loose tables of 0.1 and 0.2, the XML of the old
//! translation tool, source files, and zip files with any of these. Files are read as well
//! as their state allows: what is damaged is skipped and named, the rest is kept.

mod details_fields;
mod find_files;
mod found_file;
mod guess;
mod item_kind;
mod open_item;
mod opened;
mod pack_contents;
mod raw_contents;
mod text_contents;

pub use item_kind::ItemKind;
pub use open_item::OpenItem;
pub use opened::Opened;

use crate::{Error, Result, Strings};
use found_file::FoundFile;
use raw_contents::RawContents;

/// The translations in a file, each with the Aurora version it seems to be for. More than
/// one means that the user has to choose.
pub fn list(file: &str, data: &[u8]) -> Result<Vec<OpenItem>> {
    let (found, _) = find_files::find(file, data)?;
    let mut items = Vec::new();
    let mut first_error = None;
    for item in &found {
        match contents(item) {
            Ok(read) => {
                let (version, is_version_certain) = guess::version(&read);
                items.push(OpenItem {
                    name: item.name.clone(),
                    kind: item.kind,
                    version,
                    is_version_certain,
                });
            }
            Err(error) => first_error = first_error.or(Some(error)),
        }
    }
    match (items.is_empty(), first_error) {
        (true, Some(error)) => Err(error),
        _ => Ok(items),
    }
}

/// Opens the translation number `index` of `list`. `version` is the one the user chose, if
/// any, and `english` the texts of the version, which tables without names need.
pub fn open(
    file: &str,
    data: &[u8],
    index: usize,
    version: Option<&str>,
    english: Option<&Strings>,
) -> Result<Opened> {
    let (found, mut notes) = find_files::find(file, data)?;
    let mut readable = found.iter().filter(|item| contents(item).is_ok());
    let Some(item) = readable.nth(index) else {
        // Says why, when nothing could be read.
        if let Some(broken) = found.iter().find_map(|item| contents(item).err()) {
            return Err(broken);
        }
        return Err(Error::NotOpenable {
            file: file.to_string(),
        });
    };
    // The others are not offered, so this says why.
    for error in found.iter().filter_map(|other| contents(other).err()) {
        notes.push(format!("Left out, because it cannot be read: {error}."));
    }
    let mut read = contents(item)?;
    let version = match version {
        Some(chosen) => chosen.to_string(),
        None => guess::version(&read)
            .0
            .ok_or_else(|| Error::VersionNeeded {
                file: item.name.clone(),
            })?,
    };
    notes.append(&mut read.notes);
    text_contents::finish(item, read, &version, english, notes)
}

/// What a file holds, before its version is known.
fn contents(item: &FoundFile) -> Result<RawContents> {
    match item.kind {
        ItemKind::Pack => pack_contents::pack(item),
        ItemKind::Table => pack_contents::table(item),
        ItemKind::Xml | ItemKind::Sources => pack_contents::xml(item),
    }
}
