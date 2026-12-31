//! Reads, checks and builds language packs for the Aurora dashboard.

pub mod check;
pub mod completion;
mod completion_total;
pub mod details;
mod details_salvage;
mod equivalent;
pub mod error;
mod flag_candidate;
pub mod flags;
mod format_check;
pub mod import;
mod lam_alef;
mod language_index;
mod letter;
mod limited_list;
mod line_breaks;
mod loose;
mod ltr;
pub mod pack;
pub mod package;
mod placeholders;
mod png;
pub mod problem;
pub mod purpose;
pub mod row;
mod salvaged_table;
pub mod severity;
pub mod shape;
pub mod share;
pub mod shared_header;
mod shared_outline;
mod shared_payload;
mod shared_text;
pub mod source;
pub mod source_zip;
mod source_zip_content;
mod source_zip_file;
pub mod table;
mod text_state;
pub mod upgrade;
mod value_kind;
mod version_format;
pub mod version_rules;
pub mod xml;
mod xml_salvage;
mod zip_entry;
mod zip_format;
mod zip_read;
mod zip_salvage;
mod zip_write;

pub use details::Details;
pub use error::{Error, Result};
pub use problem::Problem;
pub use row::Row;
pub use severity::Severity;
pub use shared_header::SharedHeader;
pub use source::Source;
pub use table::Table;
pub use version_format::is_version;

/// Texts by full name, such as `DynamicStrings.IDS_LOCALE_ID` or
/// `Aurora_Main.Aurora.ApplicationLayer.BrowseButton.Text`, in file order.
pub type Strings = indexmap::IndexMap<String, String>;

/// The files inside a package, by name as stored (`Aurora_Strings.xus`).
pub type Files = std::collections::BTreeMap<String, Vec<u8>>;

/// The section that holds Aurora's own texts in the source files.
pub const MAIN_SECTION: &str = "DynamicStrings";
/// The table that section becomes inside a pack.
pub const MAIN_TABLE: &str = "Aurora_Strings.xus";
/// Aurora's details about a pack.
pub const DETAILS_FILE: &str = "language.dat";
/// The flag shown in Aurora's language list.
pub const FLAG_FILE: &str = "icon.png";
/// The texts of a translation as a source file.
pub const STRINGS_FILE: &str = "strings.xml";
/// The details of a translation as a source file.
pub const DETAILS_SOURCE_FILE: &str = "details.json";
/// The flag of a translation as a source file.
pub const FLAG_SOURCE_FILE: &str = "flag.png";
/// The text that must equal the pack's version, or Aurora refuses the pack.
pub const VERSION_TEXT: &str = "DynamicStrings.IDS_LOCALE_VERSION";
/// The longest file name the console's drives can store.
pub const MAX_FILE_NAME: usize = 42;
