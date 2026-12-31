//! The numbers that reading and writing a zip file share.

pub(crate) const LOCAL_SIGNATURE: &[u8] = b"PK\x03\x04";
pub(crate) const CENTRAL_SIGNATURE: &[u8] = b"PK\x01\x02";
pub(crate) const END_SIGNATURE: &[u8] = b"PK\x05\x06";
/// The lengths of the fixed parts, before the names and what follows them.
pub(crate) const LOCAL_LENGTH: usize = 30;
pub(crate) const CENTRAL_LENGTH: usize = 46;
pub(crate) const END_LENGTH: usize = 22;
pub(crate) const STORED: u16 = 0;
pub(crate) const DEFLATED: u16 = 8;
/// A field that is full says that the real number is in a zip64 record.
pub(crate) const IN_ZIP64_SHORT: u16 = u16::MAX;
pub(crate) const IN_ZIP64: u32 = u32::MAX;
