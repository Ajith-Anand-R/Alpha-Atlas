//! Sandboxed local Windows OpenJDK 21 compiler & runner.
//!
//! Guardrails:
//! - Isolated ephemeral temp directory removed unconditionally on drop
//! - 5 second compile timeout & 5 second execution timeout
//! - `-Xmx128m` JVM heap limit
//! - 64 KiB stdout/stderr truncation

use serde::Serialize;
use std::fs;
use std::io::{Read, Write};
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};
use uuid::Uuid;

const COMPILE_TIMEOUT: Duration = Duration::from_secs(5);
const RUN_TIMEOUT: Duration = Duration::from_secs(5);
const MAX_OUTPUT_BYTES: usize = 64 * 1024;

#[derive(Debug, Clone, Serialize)]
pub struct JavaRunResult {
    pub success: bool,
    pub stage: String,
    pub stdout: String,
    pub stderr: String,
    pub exit_code: Option<i32>,
    pub duration_ms: u64,
    pub timed_out: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct JdkStatus {
    pub available: bool,
    pub version: String,
    pub javac_path: String,
    pub java_path: String,
    pub timeout_secs: u64,
    pub max_heap: String,
    pub output_cap_kb: usize,
}

struct TempDirGuard(PathBuf);

impl Drop for TempDirGuard {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

pub fn check_jdk_status() -> JdkStatus {
    let java_out = Command::new("java").arg("-version").output();
    let javac_ok = Command::new("javac").arg("-version").output().is_ok();

    let (available, version) = match java_out {
        Ok(out) if out.status.success() && javac_ok => {
            let text = if out.stderr.is_empty() {
                String::from_utf8_lossy(&out.stdout).to_string()
            } else {
                String::from_utf8_lossy(&out.stderr).to_string()
            };
            let first = text.lines().next().unwrap_or("JDK detected").to_string();
            (true, first)
        }
        _ => (false, "javac/java not found on PATH".to_string()),
    };

    JdkStatus {
        available,
        version,
        javac_path: "javac".to_string(),
        java_path: "java".to_string(),
        timeout_secs: RUN_TIMEOUT.as_secs(),
        max_heap: "-Xmx128m".to_string(),
        output_cap_kb: MAX_OUTPUT_BYTES / 1024,
    }
}

fn detect_public_class(code: &str) -> String {
    for line in code.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("public class ") {
            let name: String = rest
                .chars()
                .take_while(|c| c.is_ascii_alphanumeric() || *c == '_')
                .collect();
            if !name.is_empty() {
                return name;
            }
        }
    }
    "Main".to_string()
}

fn read_capped<R: Read>(mut reader: R) -> String {
    let mut buf = Vec::with_capacity(4096);
    let mut chunk = [0_u8; 4096];
    let mut truncated = false;
    loop {
        match reader.read(&mut chunk) {
            Ok(0) | Err(_) => break,
            Ok(n) => {
                let remaining = MAX_OUTPUT_BYTES.saturating_sub(buf.len());
                if remaining == 0 {
                    truncated = true;
                    break;
                }
                let take = n.min(remaining);
                buf.extend_from_slice(&chunk[..take]);
                if take < n {
                    truncated = true;
                    break;
                }
            }
        }
    }
    let mut text = String::from_utf8_lossy(&buf).to_string();
    if truncated {
        text.push_str("\n...[output truncated at 64 KB]...");
    }
    text
}

fn wait_with_timeout(
    child: &mut std::process::Child,
    timeout: Duration,
) -> (Option<std::process::ExitStatus>, bool) {
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) => return (Some(status), false),
            Ok(None) => {
                if start.elapsed() >= timeout {
                    let _ = child.kill();
                    let _ = child.wait();
                    return (None, true);
                }
                std::thread::sleep(Duration::from_millis(20));
            }
            Err(_) => return (None, false),
        }
    }
}

pub fn compile_and_run(code: &str, stdin_data: &str) -> JavaRunResult {
    let started = Instant::now();
    let dir = std::env::temp_dir().join(format!("alpha-atlas-java-{}", Uuid::new_v4()));
    if let Err(err) = fs::create_dir_all(&dir) {
        return JavaRunResult {
            success: false,
            stage: "sandbox".to_string(),
            stdout: String::new(),
            stderr: format!("Failed to create sandbox dir: {err}"),
            exit_code: None,
            duration_ms: 0,
            timed_out: false,
        };
    }
    let _guard = TempDirGuard(dir.clone());

    let class_name = detect_public_class(code);
    let src_path = dir.join(format!("{class_name}.java"));
    if let Err(err) = fs::write(&src_path, code) {
        return JavaRunResult {
            success: false,
            stage: "sandbox".to_string(),
            stdout: String::new(),
            stderr: format!("Failed to write source file: {err}"),
            exit_code: None,
            duration_ms: 0,
            timed_out: false,
        };
    }

    // 1. Compile with javac
    let mut compile_child = match Command::new("javac")
        .arg("-encoding")
        .arg("UTF-8")
        .arg(&src_path)
        .current_dir(&dir)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
    {
        Ok(c) => c,
        Err(err) => {
            return JavaRunResult {
                success: false,
                stage: "compile".to_string(),
                stdout: String::new(),
                stderr: format!("Unable to invoke javac: {err}"),
                exit_code: None,
                duration_ms: started.elapsed().as_millis() as u64,
                timed_out: false,
            };
        }
    };

    let (compile_status, compile_timeout) = wait_with_timeout(&mut compile_child, COMPILE_TIMEOUT);
    let compile_stderr = compile_child
        .stderr
        .take()
        .map(read_capped)
        .unwrap_or_default();

    if compile_timeout {
        return JavaRunResult {
            success: false,
            stage: "compile".to_string(),
            stdout: String::new(),
            stderr: "Compilation timed out (5s limit).".to_string(),
            exit_code: None,
            duration_ms: started.elapsed().as_millis() as u64,
            timed_out: true,
        };
    }

    let ok_compile = compile_status.is_some_and(|s| s.success());
    if !ok_compile {
        return JavaRunResult {
            success: false,
            stage: "compile".to_string(),
            stdout: String::new(),
            stderr: compile_stderr,
            exit_code: compile_status.and_then(|s| s.code()),
            duration_ms: started.elapsed().as_millis() as u64,
            timed_out: false,
        };
    }

    // 2. Run with java -Xmx128m
    let mut run_child = match Command::new("java")
        .arg("-Xmx128m")
        .arg("-cp")
        .arg(&dir)
        .arg(&class_name)
        .current_dir(&dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
    {
        Ok(c) => c,
        Err(err) => {
            return JavaRunResult {
                success: false,
                stage: "run".to_string(),
                stdout: String::new(),
                stderr: format!("Unable to invoke java: {err}"),
                exit_code: None,
                duration_ms: started.elapsed().as_millis() as u64,
                timed_out: false,
            };
        }
    };

    if let Some(mut stdin) = run_child.stdin.take() {
        let _ = stdin.write_all(stdin_data.as_bytes());
    }

    let (run_status, run_timeout) = wait_with_timeout(&mut run_child, RUN_TIMEOUT);
    let stdout = run_child.stdout.take().map(read_capped).unwrap_or_default();
    let stderr = run_child.stderr.take().map(read_capped).unwrap_or_default();

    JavaRunResult {
        success: !run_timeout && run_status.is_some_and(|s| s.success()),
        stage: "run".to_string(),
        stdout,
        stderr: if run_timeout {
            "Execution timed out (5s limit).".to_string()
        } else {
            stderr
        },
        exit_code: run_status.and_then(|s| s.code()),
        duration_ms: started.elapsed().as_millis() as u64,
        timed_out: run_timeout,
    }
}
