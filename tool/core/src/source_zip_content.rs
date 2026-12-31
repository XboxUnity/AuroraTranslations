/// The files of a translation, each as its bytes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SourceZip {
    pub strings: Vec<u8>,
    pub details: Option<Vec<u8>>,
    pub flag: Option<Vec<u8>>,
}
