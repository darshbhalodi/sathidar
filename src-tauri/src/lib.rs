mod jobs;

use jobs::{JobObjectManager, LaunchedProcessInfo};
use tauri::State;

#[cfg(target_os = "windows")]
use std::process::Command;

/// Execute a strictly allowlisted Windows desktop action.
/// Arbitrary strings from the webview are rejected.
#[tauri::command]
fn run_system_action(
  action: String,
  job_manager: State<'_, JobObjectManager>,
) -> Result<String, String> {
  #[cfg(target_os = "windows")]
  {
    match action.as_str() {
      "open_file_explorer" => {
        job_manager.spawn_and_assign("explorer.exe", &[], "File Explorer", "open_file_explorer")?;
        Ok("Opening File Explorer.".to_string())
      }
      "open_notepad" => {
        job_manager.spawn_and_assign("notepad.exe", &[], "Notepad", "open_notepad")?;
        Ok("Opening Notepad.".to_string())
      }
      // Note: shutdown.exe does not need to be assigned to the Job Object.
      "shutdown_pc" => {
        let output = Command::new("shutdown.exe")
          .args(["/s", "/t", "5"])
          .output()
          .map_err(|err| format!("Failed to execute shutdown.exe: {err}"))?;
        if !output.status.success() {
          let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
          return Err(if stderr.is_empty() {
            "PC Shutdown failed with non-zero exit code.".to_string()
          } else {
            format!("PC Shutdown failed: {stderr}")
          });
        }
        Ok("Shutting down your PC in 5 seconds. Say CANCEL or click Abort to stop it.".to_string())
      }
      "restart_pc" => {
        let output = Command::new("shutdown.exe")
          .args(["/r", "/t", "5"])
          .output()
          .map_err(|err| format!("Failed to execute shutdown.exe: {err}"))?;
        if !output.status.success() {
          let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
          return Err(if stderr.is_empty() {
            "PC Restart failed with non-zero exit code.".to_string()
          } else {
            format!("PC Restart failed: {stderr}")
          });
        }
        Ok("Restarting your PC in 5 seconds. Say CANCEL or click Abort to stop it.".to_string())
      }
      "cancel_shutdown" => {
        let output = Command::new("shutdown.exe")
          .args(["/a"])
          .output()
          .map_err(|err| format!("Failed to execute shutdown.exe /a: {err}"))?;
        if !output.status.success() {
          let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
          return Err(if stderr.is_empty() {
            "No scheduled shutdown or restart was active.".to_string()
          } else {
            format!("Cancel shutdown failed: {stderr}")
          });
        }
        Ok("Scheduled shutdown or restart aborted.".to_string())
      }
      _ => Err(format!("Blocked: unknown system action \"{action}\".")),
    }
  }

  #[cfg(not(target_os = "windows"))]
  {
    let _ = (action, job_manager);
    Err("System actions are only supported on Windows.".to_string())
  }
}

#[tauri::command]
fn list_launched_processes(
  job_manager: State<'_, JobObjectManager>,
) -> Result<Vec<LaunchedProcessInfo>, String> {
  job_manager.list_launched_processes()
}

#[tauri::command]
fn close_launched_processes(job_manager: State<'_, JobObjectManager>) -> Result<usize, String> {
  job_manager.close_launched_processes()
}

#[tauri::command]
fn get_kill_on_close(job_manager: State<'_, JobObjectManager>) -> Result<bool, String> {
  job_manager.is_kill_on_close()
}

#[tauri::command]
fn set_kill_on_close(
  enabled: bool,
  job_manager: State<'_, JobObjectManager>,
) -> Result<bool, String> {
  job_manager.set_kill_on_close(enabled)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let job_manager = JobObjectManager::new().expect("failed to initialize Windows Job Object");

  tauri::Builder::default()
    .plugin(tauri_plugin_opener::init())
    .manage(job_manager)
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .invoke_handler(tauri::generate_handler![
      run_system_action,
      list_launched_processes,
      close_launched_processes,
      get_kill_on_close,
      set_kill_on_close
    ])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
