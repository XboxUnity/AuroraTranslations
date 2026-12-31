use std::fmt;
use std::marker::PhantomData;

use serde::de::{IgnoredAny, SeqAccess, Visitor};
use serde::{Deserialize, Deserializer, Serialize, Serializer};

/// A list that keeps at most `MAX` items while it is read.
#[derive(Debug)]
pub(crate) struct LimitedList<T, const MAX: usize> {
    pub items: Vec<T>,
    /// Whether there were more items, which were skipped without being built.
    pub is_cut: bool,
}

impl<T: Serialize, const MAX: usize> Serialize for LimitedList<T, MAX> {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        self.items.serialize(serializer)
    }
}

impl<'de, T: Deserialize<'de>, const MAX: usize> Deserialize<'de> for LimitedList<T, MAX> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_seq(LimitedListVisitor(PhantomData))
    }
}

struct LimitedListVisitor<T, const MAX: usize>(PhantomData<T>);

impl<'de, T: Deserialize<'de>, const MAX: usize> Visitor<'de> for LimitedListVisitor<T, MAX> {
    type Value = LimitedList<T, MAX>;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a list")
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut sequence: A) -> Result<Self::Value, A::Error> {
        let mut items = Vec::new();
        while items.len() < MAX {
            let Some(item) = sequence.next_element()? else {
                return Ok(LimitedList {
                    items,
                    is_cut: false,
                });
            };
            items.push(item);
        }
        let mut is_cut = false;
        while sequence.next_element::<IgnoredAny>()?.is_some() {
            is_cut = true;
        }
        Ok(LimitedList { items, is_cut })
    }
}
