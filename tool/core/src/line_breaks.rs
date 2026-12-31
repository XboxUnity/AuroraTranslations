//! Aurora wraps a long text in a message box itself. It wraps a turned text in the order it
//! is stored, so the end of the text comes out on the first line. Such texts are therefore
//! broken into lines that fit before they are turned.

use crate::shape;

/// The most letters put on one line. Aurora shows message boxes in `XuiMessageBox1` to `3`
/// (`Aurora_Skin.xui`), whose `MessageText` label is 500 or 604 units wide with 18 point
/// text. On screenshots from a console a letter takes about 11 of those units, so 45 fill
/// the narrower box; the rest is room for wider letters.
const MAX_LINE_LETTERS: usize = 38;
/// The room kept for a filled-in text, such as the name of a game.
const FILLED_TEXT_LETTERS: usize = 16;
/// The room kept for a filled-in number.
const FILLED_NUMBER_LETTERS: usize = 4;
/// The break that is added to a drawn text. The space tells it apart from a translator's
/// own breaks, which are written as CR LF, and shows nothing on the console.
const ADDED_BREAK: &str = " \n";
/// Stands for an added break while the text is turned back: line breaks stay where they are.
const OPENED_BREAK: &str = "\r\r";

/// Draws a text of the pack, breaking the long lines of the ones that Aurora would wrap.
/// Line breaks in `value` must be CR LF.
pub(crate) fn draw(name: &str, value: &str) -> String {
    let drawn = shape::draw(value);
    if drawn == value || !is_wrapped_by_aurora(name) {
        return drawn;
    }
    let broken = value
        .split("\r\n")
        .map(break_line)
        .collect::<Vec<_>>()
        .join("\r\n");
    // Bare line feeds are now the added breaks, and they stay in place when drawn.
    shape::draw(&broken)
        .split("\r\n")
        .map(|line| line.replace('\n', ADDED_BREAK))
        .collect::<Vec<_>>()
        .join("\r\n")
}

/// Turns a stored text back to how it was typed, without the added breaks.
pub(crate) fn undraw(name: &str, value: &str, is_hebrew_turned: bool) -> String {
    let is_drawn = shape::is_shaped(value) || (is_hebrew_turned && shape::turns_as_hebrew(value));
    if !is_drawn || !is_wrapped_by_aurora(name) {
        return shape::undraw(value, is_hebrew_turned);
    }
    let marked = value.replace(ADDED_BREAK, OPENED_BREAK);
    shape::undraw(&marked, is_hebrew_turned).replace(OPENED_BREAK, " ")
}

/// The texts that Aurora shows in a message box. Every other text is a label of one line or
/// a short one.
fn is_wrapped_by_aurora(name: &str) -> bool {
    name.starts_with("DynamicStrings.")
        && name.contains("_MSGBOX_")
        && !name.contains("_BUTTON")
        && !name.ends_with("_TITLE")
}

/// Puts a line feed in place of the spaces where the line gets too long.
fn break_line(line: &str) -> String {
    let mut broken = String::new();
    let mut used = 0;
    for (index, word) in line.split(' ').enumerate() {
        let width = width_of(word);
        if index == 0 {
            used = width;
        } else if used > 0 && width > 0 && used + 1 + width > MAX_LINE_LETTERS {
            broken.push('\n');
            used = width;
        } else {
            broken.push(' ');
            used += 1 + width;
        }
        broken.push_str(word);
    }
    broken
}

/// How many letters a word takes on the console.
fn width_of(word: &str) -> usize {
    let mut width = 0;
    let mut characters = word.chars();
    while let Some(character) = characters.next() {
        if is_mark(character) {
            continue;
        }
        if character != '%' {
            width += 1;
            continue;
        }
        // A placeholder: its number and flags, then the letter that says what is filled in.
        let conversion = characters
            .by_ref()
            .find(|&next| next.is_ascii_alphabetic() || next == '%');
        width += match conversion {
            Some('%') | None => 1,
            Some('s' | 'S') => FILLED_TEXT_LETTERS,
            Some(_) => FILLED_NUMBER_LETTERS,
        };
    }
    width
}

/// Marks that are drawn above or below a letter and take no room.
fn is_mark(character: char) -> bool {
    matches!(
        character,
        '\u{591}'..='\u{5c7}' | '\u{610}'..='\u{61a}' | '\u{64b}'..='\u{65f}' | '\u{670}'
    )
}
