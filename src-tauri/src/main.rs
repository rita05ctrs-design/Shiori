#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod links;

use links::Target;
use tauri::{
    webview::NewWindowResponse, window::Color, AppHandle, Manager, Url, WebviewUrl,
    WebviewWindowBuilder,
};
use tauri_plugin_deep_link::DeepLinkExt;

const BACKGROUND: Color = Color(0x07, 0x08, 0x0C, 0xFF);

fn main() {
    tauri::Builder::default()
        // First: a second launch hands over to the open window (and passes on its link)
        .plugin(tauri_plugin_single_instance::init(|app, _, _| focus(app)))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_window_state::Builder::new().build())
        .setup(|app| {
            let start = app
                .deep_link()
                .get_current()?
                .and_then(|urls| urls.iter().find_map(links::auth_return))
                .unwrap_or_else(links::site);

            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(start))
                .title("Shiori")
                .inner_size(1360.0, 860.0)
                .min_inner_size(380.0, 560.0)
                .center()
                .background_color(BACKGROUND)
                .on_navigation(|url| match links::target(url) {
                    Target::App => true,
                    Target::Browser(url) => {
                        open_in_browser(&url);
                        false
                    }
                    Target::Blocked => false,
                })
                .on_new_window(|url, _| {
                    if matches!(url.scheme(), "http" | "https" | "mailto") {
                        open_in_browser(&url);
                    }
                    NewWindowResponse::Deny
                })
                .build()?;

            let handle = app.handle().clone();
            app.deep_link().on_open_url(move |event| {
                if let Some(page) = event.urls().iter().find_map(links::auth_return) {
                    if let Some(window) = handle.get_webview_window("main") {
                        let _ = window.navigate(page);
                    }
                }
                focus(&handle);
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Shiori n'a pas pu démarrer");
}

fn open_in_browser(url: &Url) {
    let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
}

fn focus(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}
