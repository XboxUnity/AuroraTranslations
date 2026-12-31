use serde::Serialize;

/// What a received translation is to the published ones.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ReceiveStatus {
    /// There is no translation in its folder yet.
    New,
    /// The same translator changes the published one.
    Changed,
    /// The folder holds another translator's work.
    SomeoneElse,
}
