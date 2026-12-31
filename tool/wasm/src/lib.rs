//! The language pack code for the web page. See `web/src/core/core.ts` for the interface.
//!
//! Only conversion happens here; every rule is in `aurora-lang`.

pub mod bindings;
pub mod convert;
pub mod js_flag_candidate;
pub mod js_opened;
pub mod js_source;
pub mod js_source_zip;
pub mod js_upgraded;

#[cfg(feature = "test-trap")]
pub mod test_trap;
