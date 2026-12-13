use discord_rich_presence::{activity, DiscordIpc, DiscordIpcClient};
use serde::Deserialize;
use std::path::Path;
use std::process::Command;
use std::sync::mpsc::{self, Sender};
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, State, WebviewWindow, WindowEvent};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Shortcut, ShortcutState};

const DEFAULT_DISCORD_APP_ID: &str = "1579163522556756029";

#[derive(Debug, Deserialize, Clone)]
pub struct DiscordRpcPayload {
    pub enabled: bool,
    pub client_id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub cover_url: String,
    pub is_playing: bool,
    pub current_time_sec: u64,
    pub duration_sec: u64,
}

enum RpcCommand {
    Update(DiscordRpcPayload),
    Shutdown,
}

struct RpcState(Mutex<Sender<RpcCommand>>);

fn spawn_discord_worker() -> Sender<RpcCommand> {
    let (tx, rx) = mpsc::channel::<RpcCommand>();
    std::thread::spawn(move || {
        let mut client: Option<DiscordIpcClient> = None;
        let mut connected_app_id = String::new();

        while let Ok(cmd) = rx.recv() {
            match cmd {
                RpcCommand::Shutdown => {
                    if let Some(ref mut c) = client {
                        let _ = c.clear_activity();
                        let _ = c.close();
                    }
                    break;
                }
                RpcCommand::Update(p) => {
                    if !p.enabled || p.title.trim().is_empty() {
                        if let Some(ref mut c) = client {
                            let _ = c.clear_activity();
                        }
                        continue;
                    }

                    let app_id = if p.client_id.trim().is_empty() {
                        DEFAULT_DISCORD_APP_ID.to_string()
                    } else {
                        p.client_id.trim().to_string()
                    };

                    if client.is_none() || connected_app_id != app_id {
                        if let Some(ref mut old) = client {
                            let _ = old.clear_activity();
                            let _ = old.close();
                        }
                        client = None;
                        let mut c = DiscordIpcClient::new(&app_id);
                        if c.connect().is_ok() {
                            connected_app_id = app_id;
                            client = Some(c);
                        } else {
                            continue;
                        }
                    }

                    if let Some(ref mut c) = client {
                        let details = p.title.trim().to_string();
                        let state_text = if p.is_playing {
                            if p.artist.trim().is_empty() {
                                "Volna".to_string()
                            } else {
                                p.artist.trim().to_string()
                            }
                        } else if p.artist.trim().is_empty() {
                            "На паузе".to_string()
                        } else {
                            format!("На паузе • {}", p.artist.trim())
                        };

                        let mut act = activity::Activity::new()
                            .activity_type(activity::ActivityType::Listening)
                            .details(&details)
                            .state(&state_text);

                        let large_text = if p.album.trim().is_empty() {
                            "Volna".to_string()
                        } else {
                            p.album.trim().to_string()
                        };

                        let mut assets = activity::Assets::new().large_text(&large_text);
                        if !p.cover_url.trim().is_empty() {
                            assets = assets.large_image(p.cover_url.trim());
                        }
                        act = act.assets(assets);

                        if p.is_playing {
                            let now_sec = SystemTime::now()
                                .duration_since(UNIX_EPOCH)
                                .map(|d| d.as_secs() as i64)
                                .unwrap_or(0);
                            let start_ts = now_sec.saturating_sub(p.current_time_sec as i64);
                            let mut ts = activity::Timestamps::new().start(start_ts);
                            if p.duration_sec > 0 {
                                let end_ts = start_ts + p.duration_sec as i64;
                                ts = ts.end(end_ts);
                            }
                            act = act.timestamps(ts);
                        }

                        if c.set_activity(act).is_err() {
                            let _ = c.close();
                            client = None;
                        }
                    }
                }
            }
        }
    });
    tx
}

fn dispatch_native_action(app: &AppHandle, action: &str) {
    if let Some(win) = app.get_webview_window("main") {
        let js = format!(
            "window.dispatchEvent(new CustomEvent('volna-native-action', {{ detail: '{}' }}));",
            action
        );
        let _ = win.eval(&js);
    }
}

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

#[tauri::command]
fn win_minimize(window: WebviewWindow) {
    let _ = window.minimize();
}

#[tauri::command]
fn win_toggle_maximize(window: WebviewWindow) -> bool {
    let is_max = window.is_maximized().unwrap_or(false);
    if is_max {
        let _ = window.unmaximize();
        false
    } else {
        let _ = window.maximize();
        true
    }
}

#[tauri::command]
fn win_is_maximized(window: WebviewWindow) -> bool {
    window.is_maximized().unwrap_or(false)
}

#[tauri::command]
fn win_close_to_tray(window: WebviewWindow) {
    let _ = window.hide();
}

#[tauri::command]
fn win_start_drag(window: WebviewWindow) {
    let _ = window.start_dragging();
}

#[tauri::command]
fn update_discord_rpc(state: State<'_, RpcState>, payload: DiscordRpcPayload) {
    if let Ok(tx) = state.0.lock() {
        let _ = tx.send(RpcCommand::Update(payload));
    }
}

#[tauri::command]
fn get_desktop_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
async fn download_desktop_update(url: String, version: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let safe_ver: String = version
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '.' || *c == '-')
            .collect();
        let ver_tag = if safe_ver.is_empty() {
            "latest".to_string()
        } else {
            safe_ver
        };
        let dest = std::env::temp_dir().join(format!("Volna_{}_x64-setup.exe", ver_tag));
        let dest_str = dest.to_string_lossy().to_string();

        let mut cmd = Command::new("curl.exe");
        cmd.args(["-fsSL", "--retry", "2", "-o", &dest_str, &url]);
        #[cfg(windows)]
        cmd.creation_flags(0x08000000);
        let status = cmd
            .status()
            .map_err(|e| format!("Не удалось запустить curl.exe: {e}"))?;
        if !status.success() {
            return Err("Не удалось скачать обновление".to_string());
        }
        let meta = std::fs::metadata(&dest)
            .map_err(|_| "Файл обновления не найден после загрузки".to_string())?;
        if meta.len() < 1_000_000 {
            let _ = std::fs::remove_file(&dest);
            return Err("Загруженный установщик повреждён".to_string());
        }
        Ok(dest_str)
    })
    .await
    .map_err(|e| format!("Ошибка потока загрузки: {e}"))?
}

#[tauri::command]
fn install_desktop_update(app: AppHandle, installer_path: String) -> Result<(), String> {
    if !Path::new(&installer_path).exists() {
        return Err("Файл установщика не найден".to_string());
    }
    let relaunch_exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|_| {
            let local = std::env::var("LOCALAPPDATA").unwrap_or_default();
            format!(r"{}\Volna\volna-desktop.exe", local)
        });
    let esc_installer = installer_path.replace('\'', "''");
    let esc_relaunch = relaunch_exe.replace('\'', "''");
    let ps_script = format!(
        "Start-Sleep -Milliseconds 900; Start-Process -FilePath '{}' -ArgumentList '/S' -Wait; Start-Process -FilePath '{}'",
        esc_installer, esc_relaunch
    );

    let mut cmd = Command::new("powershell.exe");
    cmd.args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps_script]);
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);
    cmd.spawn()
        .map_err(|e| format!("Не удалось запустить установщик: {e}"))?;

    if let Some(rpc) = app.try_state::<RpcState>() {
        if let Ok(tx) = rpc.0.lock() {
            let _ = tx.send(RpcCommand::Shutdown);
        }
    }
    app.exit(0);
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let rpc_tx = spawn_discord_worker();

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .manage(RpcState(Mutex::new(rpc_tx)))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    if shortcut.key == Code::MediaPlayPause {
                        dispatch_native_action(app, "toggle-play");
                    } else if shortcut.key == Code::MediaTrackNext {
                        dispatch_native_action(app, "next");
                    } else if shortcut.key == Code::MediaTrackPrevious {
                        dispatch_native_action(app, "prev");
                    }
                })
                .build(),
        )
        .setup(|app| {
            // Register global media keys (non-fatal if already taken by another app)
            let gs = app.global_shortcut();
            let _ = gs.register(Shortcut::new(None, Code::MediaPlayPause));
            let _ = gs.register(Shortcut::new(None, Code::MediaTrackNext));
            let _ = gs.register(Shortcut::new(None, Code::MediaTrackPrevious));

            // System Tray menu
            let play_item = MenuItem::with_id(app, "play_pause", "Воспроизвести / Пауза", true, None::<&str>)?;
            let next_item = MenuItem::with_id(app, "next", "Следующий трек", true, None::<&str>)?;
            let prev_item = MenuItem::with_id(app, "prev", "Предыдущий трек", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let show_item = MenuItem::with_id(app, "show", "Открыть Volna", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Выйти", true, None::<&str>)?;

            let tray_menu = Menu::with_items(
                app,
                &[&play_item, &next_item, &prev_item, &sep, &show_item, &quit_item],
            )?;

            let mut tray_builder = TrayIconBuilder::with_id("volna-tray")
                .menu(&tray_menu)
                .tooltip("Volna")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "play_pause" => dispatch_native_action(app, "toggle-play"),
                    "next" => dispatch_native_action(app, "next"),
                    "prev" => dispatch_native_action(app, "prev"),
                    "show" => show_main_window(app),
                    "quit" => {
                        if let Some(rpc) = app.try_state::<RpcState>() {
                            if let Ok(tx) = rpc.0.lock() {
                                let _ = tx.send(RpcCommand::Shutdown);
                            }
                        }
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            let _ = tray_builder.build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            win_minimize,
            win_toggle_maximize,
            win_is_maximized,
            win_close_to_tray,
            win_start_drag,
            update_discord_rpc,
            get_desktop_version,
            download_desktop_update,
            install_desktop_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running Volna desktop");
}
