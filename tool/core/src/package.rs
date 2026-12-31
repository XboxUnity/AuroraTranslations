//! The `.xzp` package around the tables.

use std::collections::HashSet;

use crate::table::{ENDS_EARLY, decode_utf16, shortened, take, take_units};
use crate::{Error, Files, Result};

const MAGIC: [u8; 4] = *b"XUIZ";
const VERSION: u32 = 1;
const HEADER_SIZE: usize = 22;
/// How often the bytes of a damaged package may be handed to its files.
const MAX_COPIES: usize = 2;

/// Reads a package. `file` is only used in error messages.
pub fn read(file: &str, data: &[u8]) -> Result<Files> {
    parse(data).map_err(|reason| Error::BadPackage {
        file: file.to_owned(),
        reason,
    })
}

/// Reads what can be read of a package, damaged or not, with what was skipped. Only
/// something that is not a package is refused.
pub(crate) fn salvage(file: &str, data: &[u8]) -> Result<(Files, Vec<String>)> {
    if let Ok(files) = parse(data) {
        return Ok((files, Vec::new()));
    }
    let refused = |reason: &str| Error::BadPackage {
        file: file.to_owned(),
        reason: reason.to_owned(),
    };
    let mut rest = data;
    if take(&mut rest) != Some(MAGIC) {
        return Err(refused("it does not start like a language pack"));
    }
    let header: [u8; HEADER_SIZE - MAGIC.len()] =
        take(&mut rest).ok_or_else(|| refused(ENDS_EARLY))?;
    let [.., first, second, third, fourth, high, low] = header;
    let entries_size = u32::from_be_bytes([first, second, third, fourth]);
    let count = u16::from_be_bytes([high, low]);

    let mut notes = vec![format!(
        "{file}: the pack is damaged or cut off, so only the parts that could be read are kept."
    )];
    let listed_from = rest;
    let mut listed = Vec::new();
    for _ in 0..count {
        let Some((name, offset, length)) = next_entry(&mut rest) else {
            notes.push(format!(
                "{file}: its list of files is damaged after the file number {}.",
                listed.len()
            ));
            break;
        };
        listed.push((name, offset, length));
    }
    let contents = usize::try_from(entries_size)
        .ok()
        .and_then(|size| listed_from.get(size..))
        .unwrap_or(rest);

    let mut files = Files::new();
    // Damaged places could otherwise copy the same bytes over and over.
    let mut left_to_copy = data.len() * MAX_COPIES;
    for (name, offset, length) in listed {
        let start = usize::try_from(offset).unwrap_or(usize::MAX);
        let wanted = usize::try_from(length).unwrap_or(usize::MAX);
        let content = contents.get(start..).unwrap_or_default();
        let content = &content[..content.len().min(wanted).min(left_to_copy)];
        left_to_copy -= content.len();
        if content.len() < wanted {
            notes.push(format!(
                "{file}: the file \"{}\" in it is cut off.",
                shortened(&name)
            ));
        }
        if files
            .keys()
            .any(|known: &String| known.eq_ignore_ascii_case(&name))
        {
            notes.push(format!(
                "{file}: the file \"{}\" is there twice, the first one is used.",
                shortened(&name)
            ));
            continue;
        }
        files.insert(name, content.to_vec());
    }
    Ok((files, notes))
}

/// The name, offset and length of the next file in the list of a package.
fn next_entry(rest: &mut &[u8]) -> Option<(String, u32, u32)> {
    let length = u32::from_be_bytes(take(rest)?);
    let offset = u32::from_be_bytes(take(rest)?);
    let [name_length] = take(rest)?;
    let name = take_units(rest, usize::from(name_length))?;
    Some((decode_utf16(name).ok()?, offset, length))
}

/// Writes a package with its files in name order.
pub fn write(file: &str, files: &Files) -> Result<Vec<u8>> {
    if let Some(name) = first_repeated(files.keys()) {
        return Err(Error::BadPackage {
            file: file.to_owned(),
            reason: twice(name),
        });
    }
    let too_big = || Error::TooLong {
        name: file.to_owned(),
        reason: format!("a pack holds at most {} bytes", u32::MAX),
    };
    let count = u16::try_from(files.len()).map_err(|_| Error::TooLong {
        name: file.to_owned(),
        reason: format!(
            "it has {} files and a pack holds at most {}",
            files.len(),
            u16::MAX
        ),
    })?;

    let mut entries = Vec::new();
    let mut contents = Vec::new();
    for (name, content) in files {
        let units = name.encode_utf16().count();
        let name_length = u8::try_from(units).map_err(|_| Error::TooLong {
            name: format!("{file}: the file \"{}\"", shortened(name)),
            reason: format!(
                "its name is {units} characters long and the limit is {}",
                u8::MAX
            ),
        })?;
        let length = u32::try_from(content.len()).map_err(|_| too_big())?;
        let offset = u32::try_from(contents.len()).map_err(|_| too_big())?;
        entries.extend_from_slice(&length.to_be_bytes());
        entries.extend_from_slice(&offset.to_be_bytes());
        entries.push(name_length);
        entries.extend(name.encode_utf16().flat_map(u16::to_be_bytes));
        contents.extend_from_slice(content);
    }

    let entries_size = u32::try_from(entries.len()).map_err(|_| too_big())?;
    let size =
        u32::try_from(HEADER_SIZE + entries.len() + contents.len()).map_err(|_| too_big())?;
    let flags: u32 = 0;

    let mut data = Vec::new();
    data.extend_from_slice(&MAGIC);
    data.extend_from_slice(&VERSION.to_be_bytes());
    data.extend_from_slice(&size.to_be_bytes());
    data.extend_from_slice(&flags.to_be_bytes());
    data.extend_from_slice(&entries_size.to_be_bytes());
    data.extend_from_slice(&count.to_be_bytes());
    data.append(&mut entries);
    data.append(&mut contents);
    Ok(data)
}

fn parse(data: &[u8]) -> std::result::Result<Files, String> {
    let ends_early = || ENDS_EARLY.to_owned();
    let mut rest = data;
    if take(&mut rest).ok_or_else(ends_early)? != MAGIC {
        return Err("it does not start like a language pack".to_owned());
    }
    let version = u32::from_be_bytes(take(&mut rest).ok_or_else(ends_early)?);
    if version != VERSION {
        return Err(format!("it has the unknown format version {version}"));
    }
    let size = u32::from_be_bytes(take(&mut rest).ok_or_else(ends_early)?);
    if usize::try_from(size) != Ok(data.len()) {
        return Err(format!(
            "it says it is {size} bytes long but it is {}",
            data.len()
        ));
    }
    let _flags: [u8; 4] = take(&mut rest).ok_or_else(ends_early)?;
    let entries_size = u32::from_be_bytes(take(&mut rest).ok_or_else(ends_early)?);
    let count = u16::from_be_bytes(take(&mut rest).ok_or_else(ends_early)?);
    let (mut entries, contents) = usize::try_from(entries_size)
        .ok()
        .and_then(|size| rest.split_at_checked(size))
        .ok_or_else(|| "its list of files is larger than the pack".to_owned())?;

    // Name, offset and length of each file.
    let mut listed = Vec::new();
    for number in 1..=count {
        let length = u32::from_be_bytes(take(&mut entries).ok_or_else(ends_early)?);
        let offset = u32::from_be_bytes(take(&mut entries).ok_or_else(ends_early)?);
        let [name_length] = take(&mut entries).ok_or_else(ends_early)?;
        let name = take_units(&mut entries, usize::from(name_length))
            .ok_or_else(ends_early)
            .and_then(decode_utf16)
            .map_err(|reason| format!("the name of file number {number}: {reason}"))?;
        listed.push((name, offset, length));
    }
    if !entries.is_empty() {
        return Err(format!(
            "{} bytes are left over in its list of files",
            entries.len()
        ));
    }
    if let Some(name) = first_repeated(listed.iter().map(|(name, ..)| name)) {
        return Err(twice(name));
    }
    split_contents(contents, listed)
}

/// Gives each listed file its part of `contents`. The parts must follow each other from the
/// start to the end, so no data is copied twice and none is lost.
fn split_contents(
    contents: &[u8],
    mut listed: Vec<(String, u32, u32)>,
) -> std::result::Result<Files, String> {
    listed.sort_by_key(|&(_, offset, length)| (offset, length));
    let mut left = contents;
    let mut parts = Vec::new();
    for (name, offset, length) in listed {
        if usize::try_from(offset) != Ok(contents.len() - left.len()) {
            return Err(format!(
                "the file \"{}\" overlaps another file or leaves a gap before it",
                shortened(&name)
            ));
        }
        let (content, after) = usize::try_from(length)
            .ok()
            .and_then(|length| left.split_at_checked(length))
            .ok_or_else(|| format!("the file \"{}\" reaches past the end", shortened(&name)))?;
        left = after;
        parts.push((name, content));
    }
    if !left.is_empty() {
        return Err(format!("{} bytes at the end belong to no file", left.len()));
    }
    Ok(parts
        .into_iter()
        .map(|(name, content)| (name, content.to_vec()))
        .collect())
}

/// The first name that an earlier one equals when letter case is ignored. Aurora may not tell
/// such names apart.
fn first_repeated<'a>(names: impl IntoIterator<Item = &'a String>) -> Option<&'a str> {
    let mut seen = HashSet::new();
    names
        .into_iter()
        .find(|name| !seen.insert(name.to_lowercase()))
        .map(String::as_str)
}

fn twice(name: &str) -> String {
    format!(
        "it holds the file \"{}\" twice, not counting upper and lower case",
        shortened(name)
    )
}
