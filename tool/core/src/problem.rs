use serde::Serialize;

use crate::Severity;

/// Something wrong with a translation, worded for the translator.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Problem {
    pub severity: Severity,
    pub message: String,
    /// The full name of the text it is about, when it is about one.
    pub text: Option<String>,
}
