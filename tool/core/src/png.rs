//! Tells whether a file is a whole PNG picture of a flag's size. No picture data is decoded.

/// The width and height of a flag in pixels.
pub(crate) const FLAG_SIDE: u32 = 64;

const SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";
const HEADER_CHUNK: &[u8] = b"IHDR";
const END_CHUNK: &[u8] = b"IEND";
/// The width, the height and five single bytes about the pixels.
const HEADER_LENGTH: usize = 13;
/// A chunk's length, name and checksum are each stored in this many bytes.
const FIELD_LENGTH: usize = 4;
/// The polynomial of the CRC-32 that PNG uses, with its bits in reverse order.
const CRC_POLYNOMIAL: u32 = 0xedb8_8320;

/// The signature, then chunks with right lengths and checksums: first the header of a
/// picture of the flag's size, last the end chunk, with nothing after it.
pub(crate) fn is_flag(data: &[u8]) -> bool {
    let Some(mut rest) = data.strip_prefix(SIGNATURE) else {
        return false;
    };
    if !next_chunk(&mut rest)
        .is_some_and(|(name, content)| name == HEADER_CHUNK && is_flag_header(content))
    {
        return false;
    }
    while let Some((name, content)) = next_chunk(&mut rest) {
        if name == HEADER_CHUNK {
            return false;
        }
        if name == END_CHUNK {
            return content.is_empty() && rest.is_empty();
        }
    }
    false
}

fn is_flag_header(content: &[u8]) -> bool {
    let side = FLAG_SIDE.to_be_bytes();
    content.len() == HEADER_LENGTH && content.starts_with(&[side, side].concat())
}

/// Takes the name and content of the next chunk off `rest`, or `None` when there is no
/// whole chunk with a right checksum.
fn next_chunk<'a>(rest: &mut &'a [u8]) -> Option<(&'a [u8], &'a [u8])> {
    let (length, after) = rest.split_first_chunk::<FIELD_LENGTH>()?;
    let length = usize::try_from(u32::from_be_bytes(*length)).ok()?;
    let (checked, after) = after.split_at_checked(length.checked_add(FIELD_LENGTH)?)?;
    let (checksum, after) = after.split_first_chunk::<FIELD_LENGTH>()?;
    if u32::from_be_bytes(*checksum) != crc32(checked) {
        return None;
    }
    *rest = after;
    Some(checked.split_at(FIELD_LENGTH))
}

pub(crate) fn crc32(data: &[u8]) -> u32 {
    let mut crc = u32::MAX;
    for &byte in data {
        crc ^= u32::from(byte);
        for _ in 0..u8::BITS {
            // All ones when the lowest bit is set.
            let mask = (crc & 1).wrapping_neg();
            crc = (crc >> 1) ^ (CRC_POLYNOMIAL & mask);
        }
    }
    !crc
}
