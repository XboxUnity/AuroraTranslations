//! Reads zip files. They come from anywhere, so nothing in them is taken on trust: every
//! place is checked before it is used, and what a file unpacks to is counted as it comes.
//! The errors are reasons in plain words.

use miniz_oxide::inflate::{TINFLStatus, decompress_to_vec_with_limit};

use crate::png::crc32;
use crate::zip_entry::ZipEntry;
use crate::zip_format::{
    CENTRAL_LENGTH, CENTRAL_SIGNATURE, DEFLATED, END_LENGTH, END_SIGNATURE, IN_ZIP64,
    IN_ZIP64_SHORT, LOCAL_LENGTH, LOCAL_SIGNATURE, STORED,
};

const CUT_OFF: &str = "it is not a zip file, or it is cut off";
const DAMAGED: &str = "it is damaged";
const ZIP64: &str =
    "it is of the zip64 kind, which cannot be read, so make the zip again the usual way";
/// The flag of a file that is encrypted.
const ENCRYPTED: u16 = 1;

fn number16(data: &[u8], at: usize) -> Result<u16, String> {
    data.get(at..)
        .and_then(|rest| rest.first_chunk())
        .map(|bytes| u16::from_le_bytes(*bytes))
        .ok_or_else(|| DAMAGED.to_string())
}

fn number32(data: &[u8], at: usize) -> Result<u32, String> {
    data.get(at..)
        .and_then(|rest| rest.first_chunk())
        .map(|bytes| u32::from_le_bytes(*bytes))
        .ok_or_else(|| DAMAGED.to_string())
}

fn part(data: &[u8], at: usize, length: usize) -> Result<&[u8], String> {
    at.checked_add(length)
        .and_then(|end| data.get(at..end))
        .ok_or_else(|| DAMAGED.to_string())
}

fn size(number: u32) -> Result<usize, String> {
    usize::try_from(number).map_err(|_| DAMAGED.to_string())
}

/// Where the record at the end starts: the one whose comment reaches exactly to the end.
fn end_record(data: &[u8]) -> Result<usize, String> {
    let last = data.len().checked_sub(END_LENGTH).ok_or(CUT_OFF)?;
    let first = last.saturating_sub(usize::from(u16::MAX));
    (first..=last)
        .rev()
        .find(|&at| {
            data[at..].starts_with(END_SIGNATURE)
                && number16(data, at + 20).is_ok_and(|comment| usize::from(comment) == last - at)
        })
        .ok_or_else(|| CUT_OFF.to_string())
}

/// The files that the zip file says it holds.
pub(crate) fn entries(data: &[u8]) -> Result<Vec<ZipEntry<'_>>, String> {
    let end = end_record(data)?;
    let count = number16(data, end + 10)?;
    let length = number32(data, end + 12)?;
    let start = number32(data, end + 16)?;
    if count == IN_ZIP64_SHORT || length == IN_ZIP64 || start == IN_ZIP64 {
        return Err(ZIP64.to_string());
    }
    let mut at = size(start)?;
    if at.checked_add(size(length)?) != Some(end) {
        return Err(DAMAGED.to_string());
    }
    let mut entries = Vec::new();
    for _ in 0..count {
        let header = part(data, at, CENTRAL_LENGTH)?;
        if !header.starts_with(CENTRAL_SIGNATURE) {
            return Err(DAMAGED.to_string());
        }
        let name_length = usize::from(number16(header, 28)?);
        let extra_length = usize::from(number16(header, 30)?);
        let comment_length = usize::from(number16(header, 32)?);
        let entry = ZipEntry {
            name: part(data, at + CENTRAL_LENGTH, name_length)?,
            flags: number16(header, 8)?,
            method: number16(header, 10)?,
            checksum: number32(header, 16)?,
            packed_size: number32(header, 20)?,
            size: number32(header, 24)?,
            local_offset: number32(header, 42)?,
        };
        if [entry.packed_size, entry.size, entry.local_offset].contains(&IN_ZIP64) {
            return Err(ZIP64.to_string());
        }
        // Also for files that will be ignored: a damaged name would otherwise make one of
        // the wanted files look like one of those, and it would be left out without a word.
        local_data(data, &entry)?;
        entries.push(entry);
        at += CENTRAL_LENGTH + name_length + extra_length + comment_length;
    }
    if at != end {
        return Err(DAMAGED.to_string());
    }
    Ok(entries)
}

/// Where the content of `entry` starts, after its local header, which has to name it too.
fn local_data(data: &[u8], entry: &ZipEntry<'_>) -> Result<usize, String> {
    let at = size(entry.local_offset)?;
    let header = part(data, at, LOCAL_LENGTH)?;
    if !header.starts_with(LOCAL_SIGNATURE) {
        return Err(DAMAGED.to_string());
    }
    let name_length = usize::from(number16(header, 26)?);
    let extra_length = usize::from(number16(header, 28)?);
    if part(data, at + LOCAL_LENGTH, name_length)? != entry.name {
        return Err(DAMAGED.to_string());
    }
    Ok(at + LOCAL_LENGTH + name_length + extra_length)
}

/// The content of `entry`, which is called `shown` in errors. At most `limit` bytes of it.
pub(crate) fn unpack(
    data: &[u8],
    entry: &ZipEntry<'_>,
    shown: &str,
    limit: usize,
) -> Result<Vec<u8>, String> {
    if entry.flags & ENCRYPTED != 0 {
        return Err("it is protected with a password".to_string());
    }
    let packed = part(data, local_data(data, entry)?, size(entry.packed_size)?)?;
    let too_large = || {
        format!(
            "{shown} in it is too large, at most {} KB is allowed",
            limit / 1024
        )
    };
    let content = match entry.method {
        STORED if packed.len() > limit => return Err(too_large()),
        STORED => packed.to_vec(),
        DEFLATED => decompress_to_vec_with_limit(packed, limit).map_err(|error| {
            if error.status == TINFLStatus::HasMoreOutput {
                too_large()
            } else {
                format!("{shown} in it is damaged")
            }
        })?,
        _ => {
            return Err(format!(
                "{shown} in it is packed in a way that cannot be read, so make the zip again with the usual settings"
            ));
        }
    };
    if crc32(&content) != entry.checksum || Ok(content.len()) != size(entry.size) {
        return Err(format!("{shown} in it is damaged, its checksum is wrong"));
    }
    Ok(content)
}
