//! Reads what can be read of a zip file whose list of files is lost, as of one that is cut
//! off: every file has its own header before it.

use miniz_oxide::inflate::{TINFLStatus, decompress_to_vec_with_limit};

use crate::zip_format::{DEFLATED, LOCAL_LENGTH, LOCAL_SIGNATURE, STORED};

/// Where a local header has the way its file is packed, the packed size and the two lengths.
const METHOD_AT: usize = 8;
const PACKED_SIZE_AT: usize = 18;
const NAME_LENGTH_AT: usize = 26;
const EXTRA_LENGTH_AT: usize = 28;

/// The files that can be unpacked, by name, of at most `limit` bytes each and `total`
/// together. Only the first `count` are tried.
pub(crate) fn files(
    data: &[u8],
    limit: usize,
    total: usize,
    count: usize,
) -> Vec<(String, Vec<u8>)> {
    let number = |at: usize, length: usize| {
        data.get(at..at + length).map(|bytes| {
            bytes.iter().rev().fold(0_usize, |total, &byte| {
                total << u8::BITS | usize::from(byte)
            })
        })
    };
    let mut found = Vec::new();
    let mut at = 0;
    let mut tried = 0;
    let mut room = total;
    while tried < count && at + LOCAL_LENGTH <= data.len() {
        if !data[at..].starts_with(LOCAL_SIGNATURE) {
            at += 1;
            continue;
        }
        let header = (
            number(at + METHOD_AT, 2),
            number(at + PACKED_SIZE_AT, 4),
            number(at + NAME_LENGTH_AT, 2),
            number(at + EXTRA_LENGTH_AT, 2),
        );
        at += LOCAL_LENGTH;
        tried += 1;
        let limit = limit.min(room);
        let (Some(method), Some(packed_size), Some(name_length), Some(extra_length)) = header
        else {
            continue;
        };
        let Some(name) = data.get(at..at + name_length) else {
            continue;
        };
        let start = data.len().min(at + name_length + extra_length);
        let packed = &data[start..data.len().min(start.saturating_add(packed_size))];
        let content = if method == usize::from(STORED) {
            (packed.len() == packed_size && packed_size <= limit).then(|| packed.to_vec())
        } else if method == usize::from(DEFLATED) {
            // Some tools only write the size after the file, so all that follows is given.
            let packed = if packed_size == 0 {
                &data[start..]
            } else {
                packed
            };
            match decompress_to_vec_with_limit(packed, limit) {
                Ok(content) => Some(content),
                // What came out before the data ended is kept.
                Err(error) if error.status != TINFLStatus::HasMoreOutput => {
                    (!error.output.is_empty()).then_some(error.output)
                }
                Err(_) => None,
            }
        } else {
            None
        };
        if let Some(content) = content {
            room -= content.len().min(room);
            let name = String::from_utf8_lossy(name).replace('\\', "/");
            found.push((name, content));
            at = start + packed.len();
        }
    }
    found
}
