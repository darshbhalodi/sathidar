use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchedProcessInfo {
  pub pid: u32,
  pub name: String,
  pub action: String,
  pub launched_at_ms: u64,
  pub alive: bool,
}

#[cfg(target_os = "windows")]
mod imp {
  use super::LaunchedProcessInfo;
  use std::collections::HashMap;
  use std::ffi::c_void;
  use std::mem::{size_of, zeroed};
  use std::os::windows::io::AsRawHandle;
  use std::process::Command;
  use std::sync::Mutex;
  use std::time::{SystemTime, UNIX_EPOCH};
  use windows::Win32::Foundation::{CloseHandle, HANDLE, STILL_ACTIVE};
  use windows::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, JOBOBJECT_BASIC_PROCESS_ID_LIST,
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT,
    JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE, JobObjectBasicProcessIdList,
    JobObjectExtendedLimitInformation, QueryInformationJobObject, SetInformationJobObject,
    TerminateJobObject,
  };
  use windows::Win32::System::Threading::{
    GetExitCodeProcess, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION,
  };

  /// Owned Windows Job Object handle closed automatically on Drop.
  struct JobHandle(HANDLE);

  // SAFETY: Windows kernel Job Object handles are thread-safe to pass across threads,
  // and all operations on JobHandle are serialized through `JobObjectManager::inner`.
  unsafe impl Send for JobHandle {}
  unsafe impl Sync for JobHandle {}

  impl Drop for JobHandle {
    fn drop(&mut self) {
      // SAFETY: `self.0` is a valid Win32 Job Object handle owned exclusively by this struct.
      // Closing it releases the kernel handle (and terminates child processes if kill-on-close is ON).
      unsafe {
        let _ = CloseHandle(self.0);
      }
    }
  }

  struct JobInner {
    handle: JobHandle,
    kill_on_close: bool,
    tracked: Vec<LaunchedProcessInfo>,
  }

  pub struct JobObjectManager {
    inner: Mutex<JobInner>,
  }

  fn now_epoch_ms() -> u64 {
    SystemTime::now()
      .duration_since(UNIX_EPOCH)
      .map(|d| d.as_millis() as u64)
      .unwrap_or(0)
  }

  fn is_pid_alive(pid: u32) -> bool {
    // SAFETY: `OpenProcess` with `PROCESS_QUERY_LIMITED_INFORMATION` opens a read-only handle
    // to inspect process exit status, and `CloseHandle` always frees the handle before returning.
    unsafe {
      let Ok(proc_handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
        return false;
      };
      let mut exit_code: u32 = 0;
      let ok = GetExitCodeProcess(proc_handle, &mut exit_code).is_ok();
      let _ = CloseHandle(proc_handle);
      ok && exit_code == STILL_ACTIVE.0 as u32
    }
  }

  fn query_job_pids(job_handle: HANDLE) -> Result<Vec<u32>, String> {
    let mut capacity = 64usize;
    loop {
      let header_size = size_of::<JOBOBJECT_BASIC_PROCESS_ID_LIST>();
      let buffer_size = header_size + capacity * size_of::<usize>();
      let mut buffer = vec![0u8; buffer_size];
      let mut returned_bytes = 0u32;

      // SAFETY: `buffer` is properly sized and aligned (`u8` buffer >= struct size) for
      // `QueryInformationJobObject` to write `JOBOBJECT_BASIC_PROCESS_ID_LIST` + trailing PIDs.
      let result = unsafe {
        QueryInformationJobObject(
          job_handle,
          JobObjectBasicProcessIdList,
          buffer.as_mut_ptr() as *mut c_void,
          buffer_size as u32,
          Some(&mut returned_bytes),
        )
      };

      if let Err(err) = result {
        // ERROR_MORE_DATA (234) means our capacity was smaller than active processes in job
        if err.code().0 == 0x800700EA_u32 as i32 && capacity < 4096 {
          capacity *= 2;
          continue;
        }
        return Err(format!("Failed to query Windows Job Object PIDs: {err}"));
      }

      // SAFETY: Call succeeded and `buffer` has at least `size_of::<JOBOBJECT_BASIC_PROCESS_ID_LIST>()` bytes.
      let list_ref = unsafe { &*(buffer.as_ptr() as *const JOBOBJECT_BASIC_PROCESS_ID_LIST) };
      let count = list_ref.NumberOfProcessIdsInList as usize;
      if list_ref.NumberOfAssignedProcesses as usize > count && capacity < 4096 {
        capacity = (list_ref.NumberOfAssignedProcesses as usize).max(capacity * 2);
        continue;
      }

      // SAFETY: `ProcessIdList` has `count` contiguous `usize` entries validated by `NumberOfProcessIdsInList`.
      let pids = unsafe { std::slice::from_raw_parts(list_ref.ProcessIdList.as_ptr(), count) };
      return Ok(pids.iter().map(|&pid| pid as u32).collect());
    }
  }

  impl JobObjectManager {
    pub fn new() -> Result<Self, String> {
      // SAFETY: `CreateJobObjectW(None, None)` creates a new unnamed Windows Job Object with no limits.
      let handle = unsafe { CreateJobObjectW(None, None) }
        .map_err(|err| format!("Failed to create Windows Job Object: {err}"))?;

      Ok(Self {
        inner: Mutex::new(JobInner {
          handle: JobHandle(handle),
          kill_on_close: false,
          tracked: Vec::new(),
        }),
      })
    }

    pub fn is_kill_on_close(&self) -> Result<bool, String> {
      let guard = self
        .inner
        .lock()
        .map_err(|_| "Job Object state mutex poisoned".to_string())?;
      Ok(guard.kill_on_close)
    }

    pub fn set_kill_on_close(&self, enabled: bool) -> Result<bool, String> {
      let mut guard = self
        .inner
        .lock()
        .map_err(|_| "Job Object state mutex poisoned".to_string())?;

      // SAFETY: Zero-initialized Win32 struct with only `LimitFlags` configured; `SetInformationJobObject`
      // receives the exact struct pointer and byte size matching `JobObjectExtendedLimitInformation`.
      unsafe {
        let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = zeroed();
        info.BasicLimitInformation.LimitFlags = if enabled {
          JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        } else {
          JOB_OBJECT_LIMIT(0)
        };

        SetInformationJobObject(
          guard.handle.0,
          JobObjectExtendedLimitInformation,
          &info as *const _ as *const c_void,
          size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
        )
        .map_err(|err| format!("Failed to update Job Object kill-on-close flag: {err}"))?;
      }

      guard.kill_on_close = enabled;
      Ok(enabled)
    }

    pub fn spawn_and_assign(
      &self,
      executable: &str,
      args: &[&str],
      display_name: &str,
      action: &str,
    ) -> Result<u32, String> {
      let child = Command::new(executable)
        .args(args)
        .spawn()
        .map_err(|err| format!("Failed to launch {display_name} ({executable}): {err}"))?;

      let pid = child.id();
      let raw_handle = child.as_raw_handle();

      let mut guard = self
        .inner
        .lock()
        .map_err(|_| "Job Object state mutex poisoned".to_string())?;

      // SAFETY: `raw_handle` is a valid process handle borrowed from `child` while `child` is still in scope.
      // Assigning it to `guard.handle.0` links its process tree to our Job Object.
      let assign_res =
        unsafe { AssignProcessToJobObject(guard.handle.0, HANDLE(raw_handle)) };

      if let Err(err) = assign_res {
        // Some Windows shell launchers (e.g. explorer.exe delegating to existing shell) can exit
        // immediately before assignment; record only if alive, otherwise log non-fatal warning.
        log::warn!(
          "AssignProcessToJobObject notice for {} (PID {}): {}",
          display_name,
          pid,
          err
        );
      }

      drop(child);

      guard.tracked.retain(|p| p.pid != pid && is_pid_alive(p.pid));
      guard.tracked.push(LaunchedProcessInfo {
        pid,
        name: display_name.to_string(),
        action: action.to_string(),
        launched_at_ms: now_epoch_ms(),
        alive: is_pid_alive(pid),
      });

      Ok(pid)
    }

    pub fn list_launched_processes(&self) -> Result<Vec<LaunchedProcessInfo>, String> {
      let mut guard = self
        .inner
        .lock()
        .map_err(|_| "Job Object state mutex poisoned".to_string())?;

      let job_pids = query_job_pids(guard.handle.0)?;

      // Prune tracked processes that are neither alive nor present in the Job Object
      guard
        .tracked
        .retain(|item| job_pids.contains(&item.pid) || is_pid_alive(item.pid));

      let mut by_pid: HashMap<u32, LaunchedProcessInfo> = HashMap::new();
      for item in &mut guard.tracked {
        item.alive = job_pids.contains(&item.pid) || is_pid_alive(item.pid);
        by_pid.insert(item.pid, item.clone());
      }

      // Include any descendant/child processes inside the Job Object that were spawned indirectly
      for pid in job_pids {
        by_pid.entry(pid).or_insert_with(|| LaunchedProcessInfo {
          pid,
          name: "Job Child Process".to_string(),
          action: "job_child".to_string(),
          launched_at_ms: now_epoch_ms(),
          alive: true,
        });
      }

      let mut result: Vec<LaunchedProcessInfo> = by_pid.into_values().collect();
      result.sort_by_key(|p| p.launched_at_ms);
      Ok(result)
    }

    pub fn close_launched_processes(&self) -> Result<usize, String> {
      let mut guard = self
        .inner
        .lock()
        .map_err(|_| "Job Object state mutex poisoned".to_string())?;

      let active_job_pids = query_job_pids(guard.handle.0).unwrap_or_default();
      let count = active_job_pids.len().max(guard.tracked.len());

      // SAFETY: `guard.handle.0` is our valid owned Job Object handle. `TerminateJobObject`
      // terminates all processes currently associated with the job without closing the handle.
      unsafe {
        TerminateJobObject(guard.handle.0, 1)
          .map_err(|err| format!("Failed to terminate processes in Job Object: {err}"))?;
      }

      guard.tracked.clear();
      Ok(count)
    }
  }
}

#[cfg(not(target_os = "windows"))]
mod imp {
  use super::LaunchedProcessInfo;
  use std::sync::Mutex;

  pub struct JobObjectManager {
    kill_on_close: Mutex<bool>,
  }

  impl JobObjectManager {
    pub fn new() -> Result<Self, String> {
      Ok(Self {
        kill_on_close: Mutex::new(false),
      })
    }

    pub fn is_kill_on_close(&self) -> Result<bool, String> {
      Ok(*self
        .kill_on_close
        .lock()
        .map_err(|_| "Mutex poisoned".to_string())?)
    }

    pub fn set_kill_on_close(&self, enabled: bool) -> Result<bool, String> {
      let mut guard = self
        .kill_on_close
        .lock()
        .map_err(|_| "Mutex poisoned".to_string())?;
      *guard = enabled;
      Ok(enabled)
    }

    pub fn list_launched_processes(&self) -> Result<Vec<LaunchedProcessInfo>, String> {
      Ok(Vec::new())
    }

    pub fn close_launched_processes(&self) -> Result<usize, String> {
      Err("Windows Job Object process control is only supported on Windows.".to_string())
    }
  }
}

pub use imp::JobObjectManager;
