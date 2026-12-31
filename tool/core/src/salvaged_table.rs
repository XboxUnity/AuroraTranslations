use crate::Table;

/// What could be read of a table, damaged or not.
pub(crate) struct SalvagedTable {
    pub(crate) table: Table,
    /// How many texts the table says it has.
    pub(crate) declared: usize,
    /// What was skipped or repaired, in plain words. Empty for a whole table.
    pub(crate) notes: Vec<String>,
}
