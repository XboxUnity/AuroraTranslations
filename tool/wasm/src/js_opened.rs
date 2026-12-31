use aurora_lang::import::Opened;
use serde::Serialize;

use crate::js_source::JsSource;

/// An opened translation as the page has it.
#[derive(Serialize)]
pub struct JsOpened {
    pub source: JsSource,
    pub notes: Vec<String>,
}

impl From<Opened> for JsOpened {
    fn from(opened: Opened) -> Self {
        Self {
            source: JsSource::from(opened.source),
            notes: opened.notes,
        }
    }
}
