#[cfg(target_os = "linux")]
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let _ = app;

            #[cfg(target_os = "linux")]
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.with_webview(|webview| {
                    use webkit2gtk::{SettingsExt, WebViewExt};
                    let inner = webview.inner();
                    if let Some(settings) = inner.settings() {
                        // Desabilita exigência de gesto do usuário para autoplay de áudio e vídeo
                        settings.set_media_playback_requires_user_gesture(false);
                    }
                });
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Erro ao executar a aplicação desktop Karaokeijo");
}
