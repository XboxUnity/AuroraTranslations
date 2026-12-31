//! The conversions between the page's shapes and the core's.

use aurora_lang::{Details, Source, Strings};
use aurora_lang_wasm::convert::{pairs_from_strings, strings_from_pairs};
use aurora_lang_wasm::js_source::JsSource;

fn pair(name: &str, text: &str) -> (String, String) {
    (name.to_string(), text.to_string())
}

#[test]
fn texts_keep_their_order_both_ways() {
    let pairs = vec![pair("B.b", "two"), pair("A.a", "one")];
    let strings = strings_from_pairs(pairs.clone()).unwrap();
    assert_eq!(pairs_from_strings(strings), pairs);
}

#[test]
fn a_text_given_twice_is_refused_instead_of_dropped() {
    let error = strings_from_pairs(vec![pair("A.a", "one"), pair("A.a", "two")]).unwrap_err();
    assert_eq!(
        error.to_string(),
        "strings.xml: the text \"A.a\" is there twice"
    );
}

#[test]
fn a_source_comes_back_unchanged() {
    let mut strings = Strings::new();
    strings.insert("A.a".to_string(), "one".to_string());
    let source = Source {
        details: Details {
            language: "Swedish".to_string(),
            display_name: "svenska".to_string(),
            code: "sv-SE".to_string(),
            translator: "Sopor".to_string(),
            credit: None,
            version: "0.7".to_string(),
            source: None,
            same_as_english: Vec::new(),
        },
        strings,
        flag: vec![1, 2, 3],
    };
    let back = Source::try_from(JsSource::from(source.clone())).unwrap();
    assert_eq!(back, source);
}
