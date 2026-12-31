use serde::Serialize;

use crate::receive_counts::ReceiveCounts;
use crate::receive_message::ReceiveMessage;
use crate::receive_status::ReceiveStatus;

/// What `receive` found, for the program that asked. Every text in it has been cleaned.
#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReceiveReport {
    /// Whether the translation was written.
    pub ok: bool,
    pub folder: Option<String>,
    pub version: Option<String>,
    pub language: Option<String>,
    pub translator: Option<String>,
    pub status: Option<ReceiveStatus>,
    /// The translator of what is in the folder now.
    pub published_translator: Option<String>,
    /// What besides the texts differs from the published translation, by its name in
    /// details.json, and `flag`.
    pub changed_details: Vec<&'static str>,
    pub counts: Option<ReceiveCounts>,
    /// The errors first.
    pub messages: Vec<ReceiveMessage>,
    /// How many messages were left out.
    pub more_messages: usize,
}
