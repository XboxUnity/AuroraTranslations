//! Reading a small pasted text must not take much memory. This is a test binary
//! of its own, since it counts every allocation.

use std::alloc::{GlobalAlloc, Layout, System};
use std::sync::atomic::{AtomicUsize, Ordering};

use aurora_lang::{Strings, share};
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use miniz_oxide::deflate::compress_to_vec_zlib;
use sha2::{Digest, Sha256};

static IN_USE: AtomicUsize = AtomicUsize::new(0);
static PEAK: AtomicUsize = AtomicUsize::new(0);

struct Counting;

unsafe impl GlobalAlloc for Counting {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        let in_use = IN_USE.fetch_add(layout.size(), Ordering::SeqCst) + layout.size();
        PEAK.fetch_max(in_use, Ordering::SeqCst);
        // SAFETY: the caller's promises are passed on unchanged.
        unsafe { System.alloc(layout) }
    }

    unsafe fn dealloc(&self, pointer: *mut u8, layout: Layout) {
        IN_USE.fetch_sub(layout.size(), Ordering::SeqCst);
        // SAFETY: the caller's promises are passed on unchanged.
        unsafe { System.dealloc(pointer, layout) }
    }
}

#[global_allocator]
static ALLOCATOR: Counting = Counting;

const MIB: usize = 1024 * 1024;
/// Just under what may be unpacked.
const JSON_LENGTH: usize = 4 * MIB - 1024;
/// The unpacked JSON and a few buffers as large as it, but not a value per item.
const ALLOWED: usize = 16 * MIB;

fn shared(json: &str) -> String {
    let compressed = compress_to_vec_zlib(json.as_bytes(), 9);
    let mut payload = Sha256::digest(&compressed).to_vec();
    payload.extend_from_slice(&compressed);
    format!(
        "-----BEGIN AURORA TRANSLATION 1-----\n{}\n-----END AURORA TRANSLATION-----\n",
        STANDARD.encode(payload)
    )
}

fn peak_of(work: impl FnOnce()) -> usize {
    let before = IN_USE.load(Ordering::SeqCst);
    PEAK.store(before, Ordering::SeqCst);
    work();
    PEAK.load(Ordering::SeqCst) - before
}

// One test only, so that nothing else allocates while it counts.
#[test]
fn reading_many_small_items_takes_little_memory() {
    let english: Strings = [("A.One".to_string(), "One".to_string())]
        .into_iter()
        .collect();
    let details =
        r#"{"language":"a","displayName":"a","code":"a","translator":"a","version":"0.7"}"#;
    for (key, item) in [
        ("texts", r#"{"a":0}"#),
        ("texts", "0"),
        ("texts", "null"),
        ("texts", r#""""#),
        ("extra", r#"["",""]"#),
        ("extra", "0"),
    ] {
        let count = JSON_LENGTH / (item.len() + 1);
        let items = vec![item; count].join(",");
        let json = format!(
            r#"{{"folder":"a","details":{details},"flag":"","english":"","{key}":[{items}]}}"#
        );
        let text = shared(&json);
        drop((items, json));

        let read = peak_of(|| {
            assert!(share::read(&text, &english).is_err(), "{key}: {item}");
        });
        let header = peak_of(|| {
            // Whether it is accepted does not matter here, only what it costs.
            let _ = share::header(&text);
        });

        println!(
            "{key} of {item}: {} input, read {read}, header {header}",
            text.len()
        );
        assert!(read < ALLOWED, "{key} of {item}: read took {read} bytes");
        assert!(
            header < ALLOWED,
            "{key} of {item}: header took {header} bytes"
        );
    }
}
