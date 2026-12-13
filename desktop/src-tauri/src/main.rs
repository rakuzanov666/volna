#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(target_os = "linux")]
fn configure_linux_env() {
    // Prevent WebKitGTK 2.42+ DMABUF EGL_BAD_PARAMETER abort on NVIDIA / Mesa / Wayland / X11 / KDE Plasma 6
    // while preserving GPU compositing & WebGL. Respects explicit user override.
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }

    // Strip host KDE/system GTK3 modules (window-decorations-gtk-module, colorreload-gtk-module)
    // that fail to load against AppImage-bundled GTK3.
    if std::env::var_os("APPIMAGE").is_some() {
        std::env::remove_var("GTK_MODULES");
    }
}

fn main() {
    #[cfg(target_os = "linux")]
    configure_linux_env();

    volna_desktop_lib::run();
}
