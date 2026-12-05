use std::fmt::Write as _;

use nu_ansi_term::{Color, Style};
use serde::Deserialize;
use tauri::{App, Manager, State};
use time::UtcOffset;
use time::macros::format_description;
use tracing::field::{Field, Visit};
use tracing_appender::rolling::{RollingFileAppender, Rotation};
use tracing_subscriber::field::RecordFields;
use tracing_subscriber::fmt::FormatFields;
use tracing_subscriber::fmt::format::{DefaultFields, Writer};
use tracing_subscriber::fmt::time::OffsetTime;
use tracing_subscriber::layer::SubscriberExt;
use tracing_subscriber::util::SubscriberInitExt;
use tracing_subscriber::{EnvFilter, Layer, Registry, fmt, reload};

type LogHandle = reload::Handle<EnvFilter, Registry>;

pub fn init_tracing(app: &App) {
    let time_format = format_description!(
        "[year]-[month padding:zero]-[day padding:zero] [hour]:[minute]:[second].[subsecond digits:3]"
    );
    let time_offset = UtcOffset::current_local_offset().unwrap_or(UtcOffset::UTC);
    let timer = OffsetTime::new(time_offset, time_format);

    let path = app
        .path()
        .app_log_dir()
        .expect("failed to get app log directory");

    if !path.exists() {
        let _ = std::fs::create_dir_all(&path);
    }

    let appender = RollingFileAppender::builder()
        .rotation(Rotation::DAILY)
        .filename_prefix("hyperion")
        .filename_suffix("log")
        .max_log_files(5)
        .build(path)
        .expect("failed to create rolling file appender");

    let (writer, guard) = tracing_appender::non_blocking(appender);

    let (file_filter, reload_handle) =
        reload::Layer::new(EnvFilter::new("hyperion_lib=info,webview=info"));

    let file_layer = fmt::layer()
        .with_ansi(false)
        .fmt_fields(WebviewFields)
        .with_timer(timer.clone())
        .with_writer(writer)
        .with_filter(file_filter);

    let io_layer = fmt::layer()
        .with_ansi(true)
        .fmt_fields(WebviewFields)
        .with_timer(timer)
        .with_writer(std::io::stdout)
        .with_filter(EnvFilter::new("hyperion_lib=debug,webview=debug"));

    tracing_subscriber::registry()
        .with(file_layer)
        .with(io_layer)
        .init();

    app.manage(reload_handle);
    app.manage(guard);
}

#[derive(Debug, Deserialize, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum LogLevel {
    Trace,
    Debug,
    Info,
    Warn,
    Error,
}

impl LogLevel {
    fn as_str(self) -> &'static str {
        match self {
            LogLevel::Trace => "trace",
            LogLevel::Debug => "debug",
            LogLevel::Info => "info",
            LogLevel::Warn => "warn",
            LogLevel::Error => "error",
        }
    }
}

#[tauri::command]
#[tracing::instrument(skip(handle))]
pub fn update_log_level(level: LogLevel, handle: State<LogHandle>) {
    let lvl = level.as_str();
    let filter = format!("hyperion_lib={lvl},webview={lvl}");

    if let Err(err) = handle.reload(EnvFilter::new(filter)) {
        tracing::error!(%err, "Failed to update log level");
    }
}

#[derive(Debug, Deserialize, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum SegmentStyle {
    Cyan,
    Dim,
    Green,
    Magenta,
    Yellow,
}

impl SegmentStyle {
    fn ansi(self) -> Style {
        match self {
            SegmentStyle::Cyan => Color::Cyan.normal(),
            SegmentStyle::Dim => Style::new().dimmed(),
            SegmentStyle::Green => Color::Green.normal(),
            SegmentStyle::Magenta => Color::Magenta.normal(),
            SegmentStyle::Yellow => Color::Yellow.normal(),
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct Segment {
    text: String,
    style: Option<SegmentStyle>,
}

/// Formats fields like [`DefaultFields`], except for webview events, which
/// carry a plain `message` and a colored `styled` copy of the same text.
/// Writers that support ANSI get the colored copy, and the others, such as the
/// log file, get the plain copy.
struct WebviewFields;

impl<'writer> FormatFields<'writer> for WebviewFields {
    fn format_fields<R: RecordFields>(
        &self,
        mut writer: Writer<'writer>,
        fields: R,
    ) -> std::fmt::Result {
        let mut visitor = WebviewVisitor::default();
        fields.record(&mut visitor);

        match (visitor.message, visitor.styled) {
            // The styled copy skips the writer's ANSI sanitization. This is
            // safe because `log` builds it only from sanitized text and the
            // escape codes of `SegmentStyle`.
            (_, Some(styled)) if writer.has_ansi_escapes() => writer.write_str(&styled),
            (Some(message), Some(_)) => writer.write_str(&message),
            _ => DefaultFields::new().format_fields(writer, fields),
        }
    }
}

#[derive(Default)]
struct WebviewVisitor {
    message: Option<String>,
    styled: Option<String>,
}

impl Visit for WebviewVisitor {
    fn record_str(&mut self, field: &Field, value: &str) {
        match field.name() {
            "message" => self.message = Some(value.to_owned()),
            "styled" => self.styled = Some(value.to_owned()),
            _ => {}
        }
    }

    fn record_debug(&mut self, _field: &Field, _value: &dyn std::fmt::Debug) {}
}

fn sanitize(text: &str) -> String {
    text.chars()
        .filter(|&c| c == '\t' || c == '\n' || !c.is_control())
        .collect()
}

#[tauri::command]
pub fn log(level: LogLevel, segments: Vec<Segment>) {
    let mut message = String::new();
    let mut styled = String::new();

    for segment in &segments {
        let text = sanitize(&segment.text);

        match segment.style {
            Some(style) => {
                let _ = write!(styled, "{}", style.ansi().paint(&text));
            }
            None => styled.push_str(&text),
        }

        message.push_str(&text);
    }

    // Both fields must be recorded as `&str` for `WebviewVisitor` to see them.
    macro_rules! emit {
        ($level:expr) => {
            tracing::event!(
                target: "webview",
                $level,
                message = message.as_str(),
                styled = styled.as_str()
            )
        };
    }

    match level {
        LogLevel::Trace => emit!(tracing::Level::TRACE),
        LogLevel::Debug => emit!(tracing::Level::DEBUG),
        LogLevel::Info => emit!(tracing::Level::INFO),
        LogLevel::Warn => emit!(tracing::Level::WARN),
        LogLevel::Error => emit!(tracing::Level::ERROR),
    }
}

#[cfg(test)]
mod tests {
    use std::io;
    use std::sync::{Arc, Mutex};

    use tracing_subscriber::fmt::MakeWriter;

    use super::*;

    #[derive(Clone, Default)]
    struct Buffer(Arc<Mutex<Vec<u8>>>);

    impl io::Write for Buffer {
        fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
            self.0.lock().unwrap().extend_from_slice(buf);
            Ok(buf.len())
        }

        fn flush(&mut self) -> io::Result<()> {
            Ok(())
        }
    }

    impl<'a> MakeWriter<'a> for Buffer {
        type Writer = Buffer;

        fn make_writer(&'a self) -> Self::Writer {
            self.clone()
        }
    }

    fn capture(ansi: bool, segments: Vec<Segment>) -> String {
        let buffer = Buffer::default();
        let subscriber = tracing_subscriber::fmt()
            .with_ansi(ansi)
            .fmt_fields(WebviewFields)
            .with_writer(buffer.clone())
            .without_time()
            .with_level(false)
            .with_target(false)
            .finish();

        tracing::subscriber::with_default(subscriber, || log(LogLevel::Info, segments));

        String::from_utf8(buffer.0.lock().unwrap().clone()).unwrap()
    }

    fn segments() -> Vec<Segment> {
        vec![
            Segment {
                text: "Joined ".into(),
                style: None,
            },
            Segment {
                text: "gladd\x1b[31m".into(),
                style: Some(SegmentStyle::Magenta),
            },
        ]
    }

    #[test]
    fn colors_messages_for_ansi_writers() {
        assert_eq!(
            capture(true, segments()).trim(),
            "Joined \x1b[35mgladd[31m\x1b[0m"
        );
    }

    #[test]
    fn writes_plain_messages_for_other_writers() {
        assert_eq!(capture(false, segments()).trim(), "Joined gladd[31m");
    }

    #[test]
    fn keeps_tabs_and_newlines() {
        assert_eq!(sanitize("a\tb\nc\x07\u{9b}d"), "a\tb\ncd");
    }
}
