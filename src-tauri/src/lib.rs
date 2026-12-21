mod autostart;
mod commands;
mod data;
mod desktop_monitor;
mod hotkey;
mod updater;

use std::sync::OnceLock;
use std::time::Instant;

use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager,
};

/// 进程启动时刻，main.rs 入口处写入
pub static BOOT: OnceLock<Instant> = OnceLock::new();

#[link(name = "dwmapi")]
extern "system" {
    fn DwmSetWindowAttribute(hwnd: isize, attr: u32, value: *const u32, size: u32) -> i32;
}

/// 关闭系统圆角：卡片/贴片均用 CSS 自绘圆角；Win11 会对 ROUND 窗口额外描 1px 边框，
/// 在透明贴片模式下会显形为悬浮矩形轮廓，因此统一 DONOTROUND。
fn round_corners(w: &tauri::WebviewWindow) {
    if let Ok(hwnd) = w.hwnd() {
        let pref: u32 = 1; // DWMWCP_DONOTROUND
        unsafe { DwmSetWindowAttribute(hwnd.0 as isize, 33, &pref, 4) };
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let state = data::AppState::new();

    let builder = tauri::Builder::default()
        // 单实例：二次启动只唤起已有窗口
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            let _ = app.emit_to("main", "show-requested", ());
        }))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(state)
        .setup(|app| {
            use std::io::Write;
            let mut log = std::fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(data::data_dir().join("boot.log"))
                .ok();
            let mark = |log: &mut Option<std::fs::File>, tag: &str| {
                if let (Some(t0), Some(f)) = (BOOT.get(), log.as_mut()) {
                    let _ = writeln!(f, "{} {}", tag, t0.elapsed().as_millis());
                }
            };
            // 不再用 Mica：它会填满整个窗口背景（含卡片四周留白），形成灰框。
            // 卡片铺满窗口 + DWM 系统圆角；边框质感交给 CSS 发丝线。
            for label in ["main", "quickadd"] {
                if let Some(w) = app.get_webview_window(label) {
                    round_corners(&w);
                }
            }
            setup_tray(app)?;
            mark(&mut log, "s_tray");
            // 热键被占用（如 Ctrl+Alt+A 被 QQ 截图占着）只记录 + 弹系统通知，绝不阻断启动——
            // 之前这里 `?` 直接抛错，setup 失败 = 应用启动即闪退
            let hotkey_failed = hotkey::register(app.handle());
            if !hotkey_failed.is_empty() {
                if let Some(f) = log.as_mut() {
                    let _ = writeln!(f, "hotkey_failed {}", hotkey_failed.join(" | "));
                }
                use tauri_plugin_notification::NotificationExt;
                let combos = hotkey_failed
                    .iter()
                    .map(|s| s.split('：').next().unwrap_or(s))
                    .collect::<Vec<_>>()
                    .join("、");
                let _ = app
                    .notification()
                    .builder()
                    .title("PinTodo 有全局热键不可用")
                    .body(format!(
                        "{combos} 已被其他程序占用（常见于 QQ 等软件的截图热键）。请修改占用方的快捷键，或在 PinTodo 的 settings.json 里更换。"
                    ))
                    .show();
            }
            mark(&mut log, "s_key");
            data::spawn_reminder_loop(app.handle().clone());
            desktop_monitor::start_desktop_monitor(app.handle().clone());
            updater::cleanup_old_exe();
            mark(&mut log, "setup");
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::load_state,
            commands::save_tasks,
            commands::save_settings,
            commands::load_trash,
            commands::save_trash,
            commands::get_autostart,
            commands::set_autostart,
            commands::apply_theme,
            commands::report_ready,
            commands::set_hotkeys,
            commands::export_tasks,
            commands::import_tasks,
            commands::write_text,
            commands::read_text,
            commands::load_scratchpad,
            commands::save_scratchpad,
            updater::app_version,
            updater::check_update,
            updater::download_update,
            updater::install_update,
            commands::quit
        ]);
    #[cfg(windows)]
    {
        use std::io::Write;
        if let (Some(t0), Ok(mut f)) = (
            BOOT.get(),
            std::fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(data::data_dir().join("boot.log")),
        ) {
            let _ = writeln!(f, "pre_run {}", t0.elapsed().as_millis());
        }
    }
    builder
        .run(tauri::generate_context!())
        .expect("error while running PinTodo");
}

fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    let itoggle = MenuItemBuilder::with_id("toggle", "显示 / 隐藏").build(app)?;
    let iquick = MenuItemBuilder::with_id("quickadd", "快速添加").build(app)?;
    let iquit = MenuItemBuilder::with_id("quit", "退出 PinTodo").build(app)?;
    let menu = MenuBuilder::new(app)
        .item(&itoggle)
        .item(&iquick)
        .separator()
        .item(&iquit)
        .build()?;

    TrayIconBuilder::with_id("pintodo-tray")
        .icon(app.default_window_icon().expect("缺省图标").clone())
        .tooltip("PinTodo")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "toggle" => {
                let _ = app.emit_to("main", "hotkey", "show");
            }
            "quickadd" => {
                let _ = app.emit_to("main", "hotkey", "add");
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            // 诊断：记录所有托盘事件，定位「点托盘无反应」是事件没到还是过滤掉了
            if let Ok(mut f) = std::fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(crate::data::data_dir().join("tray.log"))
            {
                use std::io::Write;
                let _ = writeln!(f, "{:?}", event);
            }
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let _ = tray.app_handle().emit_to("main", "hotkey", "show");
            }
        })
        .build(app)?;
    Ok(())
}
