/// One file as the central directory of a zip file lists it.
pub(crate) struct ZipEntry<'a> {
    pub(crate) name: &'a [u8],
    pub(crate) flags: u16,
    pub(crate) method: u16,
    pub(crate) checksum: u32,
    pub(crate) packed_size: u32,
    pub(crate) size: u32,
    pub(crate) local_offset: u32,
}
