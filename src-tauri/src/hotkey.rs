//! 全局热键：默认 Ctrl+Alt+Space 显隐 / Ctrl+Alt+A 快速添加，可在设置里改
use std::sync::Mutex;

use tauri::{AppHandle, Emitter};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

static REGISTERED: Mutex<Vec<Shortcut>> = Mutex::new(Vec::new());

/// 逐个注册全局热键，互不影响；被其他程序占用的组合键**不阻断启动**。
/// 此前这里用 `?` 直接抛错：Ctrl+Alt+A 被 QQ 截图等程序占用时 setup 失败，
/// 整个应用启动即退（boot.log 里只到 s_tray）。返回失败清单（组合键 + 原因），
/// 由调用方写日志并通知用户。
pub fn register(app: &AppHandle) -> Vec<String> {
    let gs = app.global_shortcut();
    {
        let mut cur = REGISTERED.lock().unwrap();
        for sc in cur.iter().cloned() {
            let _ = gs.unregister(sc);
        }
        cur.clear();
    }

    let mut failed = Vec::new();
    let (show, add) = current_hotkeys(app);
    for (combo, evt) in [(show, "show"), (add, "add")] {
        let Ok(sc) = Shortcut::try_from(combo.as_str()) else {
            failed.push(format!("{combo}（格式无法识别）"));
            continue; // 单个组合键非法不影响另一个
        };
        let name = evt.to_string();
        let result = gs.on_shortcut(sc, move |app, _sc, e| {
            if e.state == ShortcutState::Pressed {
                let _ = app.emit_to("main", "hotkey", name.clone());
            }
        });
        match result {
            Ok(()) => REGISTERED.lock().unwrap().push(sc),
            Err(e) => failed.push(format!("{combo}：{e}")),
        }
    }
    failed
}

fn current_hotkeys(app: &AppHandle) -> (String, String) {
    use tauri::Manager;
    let st = app.state::<crate::data::AppState>();
    let s = st.settings.lock().unwrap();
    let show = s
        .get("hotkeyShow")
        .and_then(|v| v.as_str())
        .map(String::from)
        .unwrap_or_else(|| "Ctrl+Alt+Space".into());
    let add = s
        .get("hotkeyAdd")
        .and_then(|v| v.as_str())
        .map(String::from)
        .unwrap_or_else(|| "Ctrl+Alt+A".into());
    (show, add)
}
