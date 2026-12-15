//! Checks raw IRC lines against the JSON the frontend receives for them.
//!
//! The fixtures are shared with the frontend's handler tests, so a change to
//! what's sent over IPC fails here until the fixtures are regenerated with
//! `UPDATE_FIXTURES=1 cargo test`, and then fails there if the frontend
//! doesn't handle it.

use std::fs;
use std::path::Path;

use serde_json::Value;
use serde_json::ser::PrettyFormatter;

use super::{IrcMessage, ServerMessage};

const FIXTURES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../test/fixtures/irc");

fn parse(raw: &str) -> Value {
    let message = IrcMessage::parse(raw).expect("raw line should be valid IRC");
    let parsed = ServerMessage::parse(message).expect("message should parse");

    serde_json::to_value(parsed).expect("message should serialize")
}

fn write(path: &Path, fixture: &Value) {
    let mut out = Vec::new();
    let mut serializer =
        serde_json::Serializer::with_formatter(&mut out, PrettyFormatter::with_indent(b"\t"));

    serde::Serialize::serialize(fixture, &mut serializer).expect("fixture should serialize");
    out.push(b'\n');

    fs::write(path, out).expect("fixture should be writable");
}

#[test]
fn fixtures() {
    let update = std::env::var_os("UPDATE_FIXTURES").is_some();
    let mut count = 0;

    for entry in fs::read_dir(FIXTURES).expect("fixtures directory should exist") {
        let path = entry.expect("fixture should be readable").path();

        if path.extension().is_none_or(|ext| ext != "json") {
            continue;
        }

        let text = fs::read_to_string(&path).expect("fixture should be readable");
        let mut fixture: Value = serde_json::from_str(&text).expect("fixture should be JSON");

        let raw = fixture["raw"]
            .as_str()
            .expect("fixture should have a raw line");

        let parsed = parse(raw);

        if update {
            fixture["parsed"] = parsed;
            write(&path, &fixture);
        } else {
            assert_eq!(
                parsed,
                fixture["parsed"],
                "{} no longer parses the same; if that's intended, run UPDATE_FIXTURES=1 cargo test",
                path.display(),
            );
        }

        count += 1;
    }

    assert!(count > 0, "no fixtures found in {FIXTURES}");
}
