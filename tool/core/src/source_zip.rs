//! The zip file that holds the files of a translation: `strings.xml`, `details.json` and
//! `flag.png`. It is written with them at the top. It is also read when they are in one
//! folder, as when someone zipped the folder itself. Names are only compared, never used as
//! paths.

use crate::share::{MAX_FLAG, MAX_UNPACKED};
use crate::source_zip_file::SourceZipFile;
use crate::zip_entry::ZipEntry;
use crate::{
    DETAILS_SOURCE_FILE, Error, FLAG_SOURCE_FILE, Result, STRINGS_FILE, zip_read, zip_write,
};

pub use crate::source_zip_content::SourceZip;

/// The largest zip file that is read.
const MAX_ZIP: usize = 8 * 1024 * 1024;
/// What a Mac adds beside the files, which looks like them and is not.
const MAC_FOLDER: &str = "__MACOSX";

const STRINGS: SourceZipFile = SourceZipFile {
    name: STRINGS_FILE,
    start: "strings",
    end: ".xml",
    limit: MAX_UNPACKED,
};
const DETAILS: SourceZipFile = SourceZipFile {
    name: DETAILS_SOURCE_FILE,
    start: "details",
    end: ".json",
    limit: MAX_UNPACKED,
};
const FLAG: SourceZipFile = SourceZipFile {
    name: FLAG_SOURCE_FILE,
    start: "flag",
    end: ".png",
    limit: MAX_FLAG,
};

/// The zip file of `files`.
pub fn write(files: &SourceZip) -> Result<Vec<u8>> {
    let mut entries: Vec<(&str, &[u8])> = vec![(STRINGS.name, &files.strings)];
    if let Some(details) = &files.details {
        entries.push((DETAILS.name, details));
    }
    if let Some(flag) = &files.flag {
        entries.push((FLAG.name, flag));
    }
    zip_write::write(&entries).ok_or(Error::TooLargeForZip)
}

/// The folder and the file name of a path as a zip file has it.
fn split(path: &str) -> (&str, &str) {
    path.rsplit_once('/').unwrap_or(("", path))
}

/// The entry that is `wanted`, among the entries whose folder `among` accepts.
fn find<'a, 'data>(
    file: &str,
    entries: &'a [(String, ZipEntry<'data>)],
    wanted: &SourceZipFile,
    among: impl Fn(&str) -> bool,
) -> Result<Option<&'a (String, ZipEntry<'data>)>> {
    let mut found = entries.iter().filter(|(path, _)| {
        let (folder, name) = split(path);
        let name = name.to_ascii_lowercase();
        among(folder) && name.starts_with(wanted.start) && name.ends_with(wanted.end)
    });
    let first = found.next();
    match (first, found.next()) {
        (Some((first, _)), Some((second, _))) => Err(Error::TwoInZip {
            file: file.to_string(),
            name: wanted.name,
            first: first.clone(),
            second: second.clone(),
        }),
        _ => Ok(first),
    }
}

/// Reads the zip file called `file`.
pub fn read(file: &str, data: &[u8]) -> Result<SourceZip> {
    let bad = |reason: String| Error::BadZip {
        file: file.to_string(),
        reason,
    };
    if data.len() > MAX_ZIP {
        return Err(bad(format!(
            "it is too large, at most {} MB is allowed",
            MAX_ZIP / 1024 / 1024
        )));
    }
    let entries: Vec<(String, ZipEntry<'_>)> = zip_read::entries(data)
        .map_err(bad)?
        .into_iter()
        // Some tools on Windows write backslashes.
        .map(|entry| {
            (
                String::from_utf8_lossy(entry.name).replace('\\', "/"),
                entry,
            )
        })
        .filter(|(path, _)| !path.starts_with(MAC_FOLDER))
        .collect();
    let unpack = |found: &(String, ZipEntry<'_>), wanted: &SourceZipFile| {
        zip_read::unpack(data, &found.1, &found.0, wanted.limit).map_err(bad)
    };

    // At the top or in one folder. The other two are looked for beside the texts.
    let near = |folder: &str| !folder.contains('/');
    let strings = find(file, &entries, &STRINGS, near)?.ok_or_else(|| Error::NoStringsInZip {
        file: file.to_string(),
    })?;
    let folder = split(&strings.0).0;
    let beside = |other: &str| other == folder;
    let optional = |wanted: &SourceZipFile| {
        find(file, &entries, wanted, beside)?
            .map(|found| unpack(found, wanted))
            .transpose()
    };
    Ok(SourceZip {
        strings: unpack(strings, &STRINGS)?,
        details: optional(&DETAILS)?,
        flag: optional(&FLAG)?,
    })
}
