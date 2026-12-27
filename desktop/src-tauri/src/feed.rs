// SPDX-License-Identifier: GPL-3.0-or-later
//! Online calendars, read here and not by the pages: a page may only read
//! servers that allow web pages (CORS), and most calendar servers do not.

use std::time::Duration;

use ureq::tls::{RootCerts, TlsConfig};

const LARGEST: u64 = 10 * 1024 * 1024;

pub fn read(url: &str) -> Result<String, String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("Only http and https addresses can be read".into());
    }
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(30)))
        .user_agent("Roj")
        .tls_config(TlsConfig::builder().root_certs(RootCerts::PlatformVerifier).build())
        .build()
        .into();
    let mut response = agent.get(url).call().map_err(|e| match e {
        ureq::Error::StatusCode(code) => format!("HTTP {code}"),
        e => e.to_string(),
    })?;
    let bytes = response.body_mut().with_config().limit(LARGEST).read_to_vec().map_err(|e| e.to_string())?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;

    /// The address of a server that gives one answer.
    fn server(answer: String) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let _ = stream.read(&mut [0; 4096]);
            let _ = stream.write_all(answer.as_bytes());
        });
        format!("http://{address}/calendar.ics")
    }

    #[test]
    fn reads_a_server_that_blocks_web_pages() {
        let text = "BEGIN:VCALENDAR\nSUMMARY:نەورۆز\nEND:VCALENDAR";
        // No Access-Control-Allow-Origin.
        let url = server(format!("HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{text}", text.len()));
        assert_eq!(read(&url).as_deref(), Ok(text));
    }

    #[test]
    fn says_what_went_wrong() {
        assert_eq!(read(&server("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".into())), Err("HTTP 404".into()));
        assert!(read("file:///etc/hostname").is_err());
        let large = server(format!("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n{}", "x".repeat(LARGEST as usize + 1)));
        assert!(read(&large).is_err());
    }
}
