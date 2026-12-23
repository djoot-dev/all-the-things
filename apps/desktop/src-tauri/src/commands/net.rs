use std::net::{TcpListener, TcpStream, ToSocketAddrs};
use std::time::Duration;

#[tauri::command]
pub fn net_is_port_open(port: u16, host: Option<String>) -> bool {
    let target_host = host.unwrap_or_else(|| "127.0.0.1".to_string());
    let addr = match format!("{}:{}", target_host, port).to_socket_addrs() {
        Ok(mut addrs) => match addrs.next() {
            Some(a) => a,
            None => return false,
        },
        Err(_) => return false,
    };
    TcpStream::connect_timeout(&addr, Duration::from_millis(250)).is_ok()
}

#[tauri::command]
pub fn net_find_free_port(start: Option<u16>) -> Result<u16, String> {
    let start_port = start.unwrap_or(0);
    if start_port == 0 {
        let listener =
            TcpListener::bind("127.0.0.1:0").map_err(|e| format!("bind failed: {}", e))?;
        return listener
            .local_addr()
            .map(|a| a.port())
            .map_err(|e| format!("failed to read local addr: {}", e));
    }

    for port in start_port..=u16::MAX {
        if let Ok(listener) = TcpListener::bind(("127.0.0.1", port)) {
            drop(listener);
            return Ok(port);
        }
    }
    Err("no free port found".to_string())
}
