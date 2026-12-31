use aurora_lang::Severity;
use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct ReceiveMessage {
    pub severity: Severity,
    pub message: String,
}
