use std::fmt;

use serde::de::{Error, Unexpected, Visitor};
use serde::{Deserialize, Deserializer, Serialize, Serializer};

use crate::share::MAX_TEXT;

/// One text of a shared translation. It is read from a string, `null` or
/// `false` and nothing else, so that no other value is ever built.
#[derive(Debug)]
pub(crate) enum SharedText {
    /// Equal to the English text: `null`.
    Same,
    /// The translation does not have it: `false`.
    Missing,
    Changed(String),
    /// Longer than allowed, so it was not kept.
    TooLong,
}

impl Serialize for SharedText {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        match self {
            Self::Same => serializer.serialize_unit(),
            Self::Missing => serializer.serialize_bool(false),
            Self::Changed(text) => serializer.serialize_str(text),
            // Writing refuses long texts before it gets here.
            Self::TooLong => Err(serde::ser::Error::custom("a text is too long")),
        }
    }
}

impl<'de> Deserialize<'de> for SharedText {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_any(SharedTextVisitor)
    }
}

struct SharedTextVisitor;

impl Visitor<'_> for SharedTextVisitor {
    type Value = SharedText;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a text, null or false")
    }

    fn visit_unit<E: Error>(self) -> Result<SharedText, E> {
        Ok(SharedText::Same)
    }

    fn visit_bool<E: Error>(self, value: bool) -> Result<SharedText, E> {
        if value {
            return Err(E::invalid_value(Unexpected::Bool(value), &self));
        }
        Ok(SharedText::Missing)
    }

    fn visit_str<E: Error>(self, text: &str) -> Result<SharedText, E> {
        if text.len() > MAX_TEXT {
            return Ok(SharedText::TooLong);
        }
        Ok(SharedText::Changed(text.to_string()))
    }
}
