//! What a version of Aurora looks like. The intake of translations on GitHub is tested
//! with the same examples.

use aurora_lang::is_version;
use serde_json::Value;

const EXAMPLES: &str = include_str!("data/versions.json");

fn examples(key: &str) -> Vec<String> {
    let all: Value = serde_json::from_str(EXAMPLES).expect("the examples are JSON");
    serde_json::from_value(all[key].clone()).expect("the examples are lists of text")
}

#[test]
fn digits_one_dot_and_digits_are_a_version() {
    for version in examples("versions") {
        assert!(is_version(&version), "{version:?}");
    }
    for other in examples("others") {
        assert!(!is_version(&other), "{other:?}");
    }
}
