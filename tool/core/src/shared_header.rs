/// What a shared translation says it is, needed to load the right English file.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SharedHeader {
    /// The translation's folder name, such as `sv-SE_Sopor`.
    pub folder: String,
    /// The Aurora version it is for: `0.7`.
    pub version: String,
}
