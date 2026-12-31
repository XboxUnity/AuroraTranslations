//! Writes zip files, with the same bytes for the same content every time.

use miniz_oxide::deflate::compress_to_vec;

use crate::png::crc32;
use crate::zip_format::{CENTRAL_SIGNATURE, DEFLATED, END_SIGNATURE, LOCAL_SIGNATURE};

/// Version 2.0 of the format, the first with deflate.
const FORMAT_VERSION: u16 = 20;
/// Midnight on 1 January 1980, the first time a zip file can say.
const TIME: u16 = 0;
const DATE: u16 = 0x0021;
const COMPRESSION_LEVEL: u8 = 6;

/// The files of `files`, names and contents, in that order. `None` when it is too much for
/// a zip file without zip64.
pub(crate) fn write(files: &[(&str, &[u8])]) -> Option<Vec<u8>> {
    let mut zip = Vec::new();
    let mut central = Vec::new();
    for (name, content) in files {
        let packed = compress_to_vec(content, COMPRESSION_LEVEL);
        let offset = u32::try_from(zip.len()).ok()?;
        // What the local header and the central directory both say, from the version on.
        let mut said = Vec::new();
        for number in [FORMAT_VERSION, 0, DEFLATED, TIME, DATE] {
            said.extend(number.to_le_bytes());
        }
        for number in [
            crc32(content),
            u32::try_from(packed.len()).ok()?,
            u32::try_from(content.len()).ok()?,
        ] {
            said.extend(number.to_le_bytes());
        }
        said.extend(u16::try_from(name.len()).ok()?.to_le_bytes());
        // No extra field.
        said.extend(0u16.to_le_bytes());

        zip.extend(LOCAL_SIGNATURE);
        zip.extend(&said);
        zip.extend(name.as_bytes());
        zip.extend(&packed);

        central.extend(CENTRAL_SIGNATURE);
        central.extend(FORMAT_VERSION.to_le_bytes());
        central.extend(&said);
        // No comment, the first disk, and no attributes of the file.
        central.extend([0; 10]);
        central.extend(offset.to_le_bytes());
        central.extend(name.as_bytes());
    }
    let count = u16::try_from(files.len()).ok()?.to_le_bytes();
    let start = u32::try_from(zip.len()).ok()?;
    let length = u32::try_from(central.len()).ok()?;
    zip.extend(&central);
    zip.extend(END_SIGNATURE);
    // The first disk, twice.
    zip.extend([0; 4]);
    zip.extend(count);
    zip.extend(count);
    zip.extend(length.to_le_bytes());
    zip.extend(start.to_le_bytes());
    // No comment.
    zip.extend(0u16.to_le_bytes());
    Some(zip)
}
