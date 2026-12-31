/// What `build` writes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OutputForm {
    /// The file as the core builds it: the pack, or the zip for Aurora 0.1 and 0.2.
    AsBuilt,
    /// The plain table of Aurora 0.1 and 0.2.
    Table,
}
