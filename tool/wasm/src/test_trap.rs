//! Only in the test build: a real crash, for testing how the page recovers.

use std::sync::atomic::{AtomicBool, Ordering};

use wasm_bindgen::prelude::*;

static TRAPPED: AtomicBool = AtomicBool::new(false);

#[wasm_bindgen]
pub fn trap() {
    TRAPPED.store(true, Ordering::Relaxed);
    panic!("a test trap");
}

/// True in an instance in which `trap` was called.
#[wasm_bindgen]
pub fn trapped() -> bool {
    TRAPPED.load(Ordering::Relaxed)
}
