use aurora_lang::{Error, Strings, xml};

const FILE: &str = "strings.xml";

fn read(text: &str) -> Strings {
    xml::read(FILE, text.as_bytes()).expect("the text is valid")
}

fn bad_reason(data: &[u8]) -> String {
    match xml::read(FILE, data) {
        Err(Error::BadXml { file, reason }) => {
            assert_eq!(file, FILE);
            reason
        }
        other => panic!("expected BadXml, got {other:?}"),
    }
}

fn pairs(strings: &Strings) -> Vec<(&str, &str)> {
    strings
        .iter()
        .map(|(name, value)| (name.as_str(), value.as_str()))
        .collect()
}

#[test]
fn reads_texts_in_file_order() {
    let strings = read(
        "<root>\n<data name=\"B.Two\"><value>2</value></data>\n<data name=\"A.One\"><value>1</value></data>\n</root>\n",
    );
    assert_eq!(pairs(&strings), [("B.Two", "2"), ("A.One", "1")]);
}

#[test]
fn every_line_break_becomes_crlf() {
    let strings =
        read("<root><data name=\"a\"><value>1\n2\r\n3\r4&#10;5&#13;&#10;6</value></data></root>");
    assert_eq!(strings["a"], "1\r\n2\r\n3\r\n4\r\n5\r\n6");
}

#[test]
fn keeps_whitespace_and_decodes_references() {
    let strings = read(
        "<root><data name=\"a&amp;b\"><value>  &lt;&gt;&amp;&quot;&apos;&#x221e;<![CDATA[<x>]]><!-- note --> \t</value></data></root>",
    );
    assert_eq!(pairs(&strings), [("a&b", "  <>&\"'\u{221e}<x> \t")]);
}

#[test]
fn accepts_any_letter_case_a_byte_order_mark_and_other_elements() {
    let strings = read(
        "\u{feff}<?xml version=\"1.0\"?>\n<Root><resheader name=\"x\"><value>no</value></resheader><Data Name=\"a\"><Value>yes</Value><comment>no</comment></Data></Root>",
    );
    assert_eq!(pairs(&strings), [("a", "yes")]);
}

#[test]
fn data_without_a_value_is_an_empty_text() {
    let strings = read(
        "<root><data name=\"a\"/><data name=\"b\"></data><data name=\"c\"><value/></data></root>",
    );
    assert_eq!(pairs(&strings), [("a", ""), ("b", ""), ("c", "")]);
}

#[test]
fn refuses_what_is_not_xml_and_names_the_line() {
    for text in [
        "<root>\n<data name=\"a\"><value>x & y</value></data>\n</root>",
        "<root>\n<data name=\"a\"><value>x < y</value></data>\n</root>",
        "<root>\n<data name=\"a\"><value>x</data>\n</root>",
        "<root>\n<data name=\"a\"><value>x &nbsp; y</value></data>\n</root>",
    ] {
        let reason = bad_reason(text.as_bytes());
        assert!(reason.starts_with("line 2: "), "{text}: {reason}");
    }
}

#[test]
fn refuses_a_file_that_stops_early_or_has_stray_text() {
    bad_reason(b"<root><data name=\"a\"><value>x</value></data>");
    bad_reason(b"hello");
    bad_reason(b"<root/><root><data name=\"a\"/></root>");
    bad_reason(b"<root><data name=\"a\">lost</data></root>");
}

#[test]
fn refuses_tags_inside_a_text_and_a_second_value() {
    bad_reason(b"<root><data name=\"a\"><value>a<b>bold</b></value></data></root>");
    bad_reason(b"<root><data name=\"a\"><value>1</value><value>2</value></data></root>");
}

#[test]
fn refuses_characters_xml_cannot_hold() {
    bad_reason(b"<root><data name=\"a\"><value>\x01</value></data></root>");
    bad_reason(b"<root><data name=\"a\"><value>&#1;</value></data></root>");
}

#[test]
fn refuses_text_that_is_not_utf_8() {
    let reason = bad_reason(b"<root>\n<data name=\"a\"><value>\xe5</value></data></root>");
    assert!(reason.starts_with("line 2: "), "{reason}");
    assert!(reason.contains("UTF-8"), "{reason}");
}

#[test]
fn refuses_data_without_a_name() {
    bad_reason(b"<root><data><value>x</value></data></root>");
    bad_reason(b"<root><data name=\"\"><value>x</value></data></root>");
}

#[test]
fn refuses_a_name_used_twice() {
    let result = xml::read(FILE, b"<root><data name=\"a\"/><data name=\"a\"/></root>");
    assert!(
        matches!(&result, Err(Error::DuplicateText { file, name }) if file == FILE && name == "a"),
        "{result:?}"
    );
}

#[test]
fn refuses_a_file_without_texts() {
    bad_reason(b"<root></root>");
    bad_reason(b"");
}

#[test]
fn writes_the_layout_of_the_english_file() {
    let strings: Strings = [
        ("a\"<b".to_string(), "1\r\n\"2\" & <3>".to_string()),
        ("c".to_string(), String::new()),
    ]
    .into_iter()
    .collect();
    assert_eq!(
        xml::write(&strings),
        "<root>\n<data name=\"a&quot;&lt;b\"><value>1\n\"2\" &amp; &lt;3&gt;</value></data>\n<data name=\"c\"><value></value></data>\n</root>\n"
    );
}

#[test]
fn a_character_xml_cannot_hold_never_breaks_the_file() {
    let strings: Strings = [("a".to_string(), "x\u{1}y\u{ffff}".to_string())]
        .into_iter()
        .collect();
    let written = xml::write(&strings);
    assert_eq!(read(&written)["a"], "x\u{fffd}y\u{fffd}");
}

#[test]
fn the_english_files_survive_read_write_read() {
    for (version, count) in [("0.6", 2293), ("0.7", 2633)] {
        let path = format!(
            "{}/../../translations/{version}/EN-US.xml",
            env!("CARGO_MANIFEST_DIR")
        );
        let data = std::fs::read(&path).expect("the English file is there");
        let first = xml::read(&path, &data).expect("the English file is valid");
        assert_eq!(first.len(), count);
        let second = read(&xml::write(&first));
        assert_eq!(pairs(&second), pairs(&first));
    }
}

#[test]
fn refuses_words_in_an_unknown_tag_and_names_the_text() {
    for data in [
        "<vaule>x</vaule>",
        "<value>1</value><vaule>x</vaule>",
        "<other><deeper>x</deeper></other>",
        "x",
    ] {
        let text = format!("<root><data name=\"A.Text\">{data}</data></root>");
        let reason = bad_reason(text.as_bytes());
        assert!(reason.contains("\"A.Text\""), "{data}: {reason}");
    }
}

#[test]
fn allows_comments_and_empty_unknown_tags() {
    let strings = read(
        "<root><data name=\"a\"><comment>note <b>bold</b></comment><other/><value>1</value><comment>more</comment></data></root>",
    );
    assert_eq!(pairs(&strings), [("a", "1")]);
}

#[test]
fn parser_errors_are_in_plain_words() {
    const BROKEN: &str = "line 2: this is not valid XML, look for a missing or extra \"<\", \">\", \"&\" or quote mark";
    for text in [
        "<root>\n<data name=\"a\"><value>x & y</value></data>\n</root>",
        "<root>\n<data name=\"a\"><value>x</data>\n</root>",
        "<root>\n<data name=a><value>x</value></data>\n</root>",
        "<root>\n<data name=\"&nbsp;\"><value>x</value></data>\n</root>",
        "<root>\n<data name=\"a\"><value>&#zz;</value></data>\n</root>",
    ] {
        assert_eq!(bad_reason(text.as_bytes()), BROKEN, "{text}");
    }
}
