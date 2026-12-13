use super::prefix::IrcPrefix;
use super::*;

fn tags(pairs: &[(&str, &str)]) -> IrcTags {
    IrcTags(
        pairs
            .iter()
            .map(|(key, value)| (key.to_string(), value.to_string()))
            .collect(),
    )
}

fn message(command: &str, params: &[&str]) -> IrcMessage {
    IrcMessage {
        tags: IrcTags::default(),
        prefix: None,
        command: command.to_owned(),
        params: params.iter().map(|param| param.to_string()).collect(),
    }
}

mod parse {
    use super::*;

    #[test]
    fn a_line_with_tags_prefix_and_params() {
        assert_eq!(
            IrcMessage::parse(
                "@badges=moderator/1;color=#FF4500 :alice!alice@alice.tmi.twitch.tv PRIVMSG #bob :hello world"
            ),
            Ok(IrcMessage {
                tags: tags(&[("badges", "moderator/1"), ("color", "#FF4500")]),
                prefix: Some(IrcPrefix::Full {
                    nick: "alice".to_owned(),
                    user: Some("alice".to_owned()),
                    host: Some("alice.tmi.twitch.tv".to_owned()),
                }),
                ..message("PRIVMSG", &["#bob", "hello world"])
            })
        );
    }

    #[test]
    fn middle_params_then_a_trailing_one() {
        assert_eq!(
            IrcMessage::parse("CAP * ACK :twitch.tv/tags twitch.tv/commands"),
            Ok(message(
                "CAP",
                &["*", "ACK", "twitch.tv/tags twitch.tv/commands"]
            ))
        );
    }

    #[test]
    fn a_trailing_param_with_spaces_and_colons() {
        assert_eq!(
            IrcMessage::parse("PRIVMSG #bob :a :b  c"),
            Ok(message("PRIVMSG", &["#bob", "a :b  c"]))
        );
    }

    #[test]
    fn an_empty_trailing_param() {
        assert_eq!(
            IrcMessage::parse("PRIVMSG #bob :"),
            Ok(message("PRIVMSG", &["#bob", ""]))
        );
    }

    #[test]
    fn a_carriage_return() {
        assert_eq!(
            IrcMessage::parse("PING\r"),
            Err(IrcParseError::NewlinesInMessage)
        );
    }

    #[test]
    fn a_line_feed() {
        assert_eq!(
            IrcMessage::parse("PRIVMSG #bob :a\nPART #bob"),
            Err(IrcParseError::NewlinesInMessage)
        );
    }
}

/// Outgoing messages are sent as formatted here.
mod display {
    use super::*;

    #[test]
    fn a_single_word() {
        assert_eq!(
            message("PRIVMSG", &["#bob", "hi"]).to_string(),
            "PRIVMSG #bob hi"
        );
    }

    #[test]
    fn a_param_with_a_space() {
        assert_eq!(
            message("PRIVMSG", &["#bob", "hello world"]).to_string(),
            "PRIVMSG #bob :hello world"
        );
    }

    #[test]
    fn a_param_starting_with_a_colon() {
        assert_eq!(
            message("PRIVMSG", &["#bob", ":)"]).to_string(),
            "PRIVMSG #bob ::)"
        );
    }
}
