//! How each Arabic and Farsi letter looks depending on its neighbours. The table
//! comes from the RTeeL converter.

use crate::lam_alef::LamAlef;

/// One letter and its joined shapes. `'\0'` marks a shape the letter never takes.
#[derive(Debug)]
pub(crate) struct Letter {
    pub(crate) id: char,
    pub(crate) first: char,
    pub(crate) mid: char,
    pub(crate) final_form: char,
    pub(crate) isolated: char,
    pub(crate) connects_to_previous: bool,
    pub(crate) connects_to_next: bool,
    /// The single shape this letter forms with a lam before it.
    pub(crate) lam_alef: Option<LamAlef>,
}

impl Letter {
    pub(crate) fn find(id: char) -> Option<&'static Letter> {
        LETTERS.iter().find(|letter| letter.id == id)
    }

    /// The letter that `form` is a joined shape of. Yeh and alef maksura share
    /// their first and middle shapes, and searching from the end finds yeh,
    /// which is the usual one there.
    pub(crate) fn find_by_form(form: char) -> Option<&'static Letter> {
        LETTERS.iter().rev().find(|letter| {
            [letter.first, letter.mid, letter.final_form, letter.isolated].contains(&form)
        })
    }

    /// The alef that `form` writes together with a lam.
    pub(crate) fn find_by_lam_alef(form: char) -> Option<&'static Letter> {
        LETTERS.iter().find(|letter| {
            letter
                .lam_alef
                .is_some_and(|pair| pair.isolated == form || pair.final_form == form)
        })
    }
}

/// Which neighbours a letter joins: the previous one, then the next one.
const JOINS_NONE: [bool; 2] = [false, false];
const JOINS_PREVIOUS: [bool; 2] = [true, false];
const JOINS_BOTH: [bool; 2] = [true, true];

/// `forms` are first, middle, final and isolated.
const fn letter(id: char, forms: [char; 4], joins: [bool; 2], lam_alef: Option<LamAlef>) -> Letter {
    let [first, mid, final_form, isolated] = forms;
    let [connects_to_previous, connects_to_next] = joins;
    Letter {
        id,
        first,
        mid,
        final_form,
        isolated,
        connects_to_previous,
        connects_to_next,
        lam_alef,
    }
}

const LETTERS: &[Letter] = &[
    letter(
        '\u{0621}',
        ['\u{fe80}', '\u{fe80}', '\u{fe80}', '\u{fe80}'],
        JOINS_NONE,
        None,
    ),
    letter(
        '\u{0622}',
        ['\u{fe81}', '\u{fe82}', '\u{fe82}', '\u{fe81}'],
        JOINS_PREVIOUS,
        Some(LamAlef {
            isolated: '\u{fef5}',
            final_form: '\u{fef6}',
        }),
    ),
    letter(
        '\u{0623}',
        ['\u{fe83}', '\u{fe84}', '\u{fe84}', '\u{fe83}'],
        JOINS_PREVIOUS,
        Some(LamAlef {
            isolated: '\u{fef7}',
            final_form: '\u{fef8}',
        }),
    ),
    letter(
        '\u{0624}',
        ['\u{fe85}', '\u{fe86}', '\u{fe86}', '\u{fe85}'],
        JOINS_PREVIOUS,
        None,
    ),
    letter(
        '\u{0625}',
        ['\u{fe87}', '\u{fe88}', '\u{fe88}', '\u{fe87}'],
        JOINS_PREVIOUS,
        Some(LamAlef {
            isolated: '\u{fef9}',
            final_form: '\u{fefa}',
        }),
    ),
    letter(
        '\u{0626}',
        ['\u{fe8b}', '\u{fe8c}', '\u{fe8a}', '\u{fe89}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0627}',
        ['\u{fe8d}', '\u{fe8e}', '\u{fe8e}', '\u{fe8d}'],
        JOINS_PREVIOUS,
        Some(LamAlef {
            isolated: '\u{fefb}',
            final_form: '\u{fefc}',
        }),
    ),
    letter(
        '\u{0628}',
        ['\u{fe91}', '\u{fe92}', '\u{fe90}', '\u{fe8f}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0629}',
        ['\0', '\0', '\u{fe94}', '\u{fe93}'],
        JOINS_PREVIOUS,
        None,
    ),
    letter(
        '\u{062a}',
        ['\u{fe97}', '\u{fe98}', '\u{fe96}', '\u{fe95}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{062b}',
        ['\u{fe9b}', '\u{fe9c}', '\u{fe9a}', '\u{fe99}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{062c}',
        ['\u{fe9f}', '\u{fea0}', '\u{fe9e}', '\u{fe9d}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{062d}',
        ['\u{fea3}', '\u{fea4}', '\u{fea2}', '\u{fea1}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{062e}',
        ['\u{fea7}', '\u{fea8}', '\u{fea6}', '\u{fea5}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{062f}',
        ['\u{fea9}', '\u{feaa}', '\u{feaa}', '\u{fea9}'],
        JOINS_PREVIOUS,
        None,
    ),
    letter(
        '\u{0630}',
        ['\u{feab}', '\u{feac}', '\u{feac}', '\u{feab}'],
        JOINS_PREVIOUS,
        None,
    ),
    letter(
        '\u{0631}',
        ['\u{fead}', '\u{feae}', '\u{feae}', '\u{fead}'],
        JOINS_PREVIOUS,
        None,
    ),
    letter(
        '\u{0632}',
        ['\u{feaf}', '\u{feb0}', '\u{feb0}', '\u{feaf}'],
        JOINS_PREVIOUS,
        None,
    ),
    letter(
        '\u{0633}',
        ['\u{feb3}', '\u{feb4}', '\u{feb2}', '\u{feb1}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0634}',
        ['\u{feb7}', '\u{feb8}', '\u{feb6}', '\u{feb5}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0635}',
        ['\u{febb}', '\u{febc}', '\u{feba}', '\u{feb9}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0636}',
        ['\u{febf}', '\u{fec0}', '\u{febe}', '\u{febd}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0637}',
        ['\u{fec3}', '\u{fec4}', '\u{fec2}', '\u{fec1}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0638}',
        ['\u{fec7}', '\u{fec8}', '\u{fec6}', '\u{fec5}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0639}',
        ['\u{fecb}', '\u{fecc}', '\u{feca}', '\u{fec9}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{063a}',
        ['\u{fecf}', '\u{fed0}', '\u{fece}', '\u{fecd}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0640}',
        ['\u{0640}', '\u{0640}', '\u{0640}', '\u{0640}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0641}',
        ['\u{fed3}', '\u{fed4}', '\u{fed2}', '\u{fed1}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0642}',
        ['\u{fed7}', '\u{fed8}', '\u{fed6}', '\u{fed5}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0643}',
        ['\u{fedb}', '\u{fedc}', '\u{feda}', '\u{fed9}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0644}',
        ['\u{fedf}', '\u{fee0}', '\u{fede}', '\u{fedd}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0645}',
        ['\u{fee3}', '\u{fee4}', '\u{fee2}', '\u{fee1}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0646}',
        ['\u{fee7}', '\u{fee8}', '\u{fee6}', '\u{fee5}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0647}',
        ['\u{feeb}', '\u{feec}', '\u{feea}', '\u{fee9}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0648}',
        ['\u{feed}', '\u{feee}', '\u{feee}', '\u{feed}'],
        JOINS_PREVIOUS,
        None,
    ),
    letter(
        '\u{0649}',
        ['\u{fef3}', '\u{fef4}', '\u{fef0}', '\u{feef}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{064a}',
        ['\u{fef3}', '\u{fef4}', '\u{fef2}', '\u{fef1}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{067e}',
        ['\u{fb58}', '\u{fb59}', '\u{fb57}', '\u{fb56}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0686}',
        ['\u{fb7c}', '\u{fb7d}', '\u{fb7b}', '\u{fb7a}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{0698}',
        ['\u{fb8a}', '\u{fb8b}', '\u{fb8b}', '\u{fb8a}'],
        JOINS_PREVIOUS,
        None,
    ),
    letter(
        '\u{06a9}',
        ['\u{fb90}', '\u{fb91}', '\u{fb8f}', '\u{fb8e}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{06af}',
        ['\u{fb94}', '\u{fb95}', '\u{fb93}', '\u{fb92}'],
        JOINS_BOTH,
        None,
    ),
    letter(
        '\u{06cc}',
        ['\u{fbfe}', '\u{fbff}', '\u{fbfd}', '\u{fbfc}'],
        JOINS_BOTH,
        None,
    ),
];
