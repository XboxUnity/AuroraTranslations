/// One of the files that hold a translation, as a zip file has it.
pub(crate) struct SourceZipFile {
    /// The name it is saved under.
    pub(crate) name: &'static str,
    /// What comes before and after the rest of a name that is this file, in lower case.
    pub(crate) start: &'static str,
    pub(crate) end: &'static str,
    pub(crate) limit: usize,
}
