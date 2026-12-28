//! Decides where a link opens. The page itself gets no access to the computer.

use tauri::Url;

/// `tauri build --debug` talks to a local `next start` on port 3100.
pub const SITE: &str = if cfg!(debug_assertions) {
    "http://localhost:3100"
} else {
    "https://shiori-ba4a.onrender.com"
};

#[derive(Debug, PartialEq)]
pub enum Target {
    App,
    Browser(Url),
    Blocked,
}

pub fn target(url: &Url) -> Target {
    let host = url.host_str().unwrap_or_default();
    if url.as_str() == "about:blank" || url.origin() == site().origin() {
        return Target::App;
    }
    // AniList sign-in keeps its anti-forgery cookie in the app, so it must stay here
    if url.scheme() == "https" && host == "anilist.co" {
        return Target::App;
    }
    if url.scheme() == "https" && host.ends_with(".supabase.co") && url.path() == "/auth/v1/authorize" {
        return Target::Browser(with_app_return(url));
    }
    match url.scheme() {
        "http" | "https" | "mailto" => Target::Browser(url.clone()),
        _ => Target::Blocked,
    }
}

/// Google refuses embedded windows: sign-in happens in the browser, and `app=1` asks the site
/// to send the code back here instead of using it there.
fn with_app_return(url: &Url) -> Url {
    let pairs: Vec<(String, String)> = url
        .query_pairs()
        .map(|(key, value)| {
            let value = match (key.as_ref(), Url::parse(&value)) {
                ("redirect_to", Ok(mut back)) => {
                    back.query_pairs_mut().append_pair("app", "1");
                    back.to_string()
                }
                _ => value.into_owned(),
            };
            (key.into_owned(), value)
        })
        .collect();
    let mut url = url.clone();
    url.query_pairs_mut().clear().extend_pairs(pairs);
    url
}

/// `shiori://auth-callback?code=…` → the site's own callback. The code alone is useless without
/// the secret kept in this window, so a forged link cannot sign anyone in.
pub fn auth_return(url: &Url) -> Option<Url> {
    if url.scheme() != "shiori" || url.host_str() != Some("auth-callback") {
        return None;
    }
    let mut page = site().join("/auth/callback").ok()?;
    if let Some((_, code)) = url.query_pairs().find(|(key, _)| key == "code") {
        page.query_pairs_mut().append_pair("code", &code);
    }
    Some(page)
}

pub fn site() -> Url {
    Url::parse(SITE).expect("valid site address")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    #[test]
    fn site_stays_in_the_app() {
        assert_eq!(target(&site().join("/library").unwrap()), Target::App);
        assert_eq!(target(&url("https://anilist.co/api/v2/oauth/authorize?x=1")), Target::App);
    }

    #[test]
    fn other_sites_open_in_the_browser() {
        for link in ["https://www.crunchyroll.com/fr", "https://anilist.co.evil.com/", "mailto:a@b.c"] {
            assert_eq!(target(&url(link)), Target::Browser(url(link)));
        }
        assert_eq!(target(&url("file:///C:/Windows/notepad.exe")), Target::Blocked);
        assert_eq!(target(&url("ms-settings:display")), Target::Blocked);
    }

    #[test]
    fn google_sign_in_asks_to_come_back() {
        let start = url("https://x.supabase.co/auth/v1/authorize?provider=google&redirect_to=https%3A%2F%2Fsite.test%2Fauth%2Fcallback&code_challenge=abc");
        let Target::Browser(sent) = target(&start) else { panic!() };
        let get = |k: &str| sent.query_pairs().find(|(key, _)| key == k).map(|(_, v)| v.into_owned());
        assert_eq!(get("redirect_to").unwrap(), "https://site.test/auth/callback?app=1");
        assert_eq!(get("code_challenge").unwrap(), "abc");
        assert_eq!(get("provider").unwrap(), "google");
    }

    #[test]
    fn only_the_sign_in_link_comes_back() {
        let page = auth_return(&url("shiori://auth-callback?code=a%26b&next=//evil.com")).unwrap();
        assert_eq!(page, site().join("/auth/callback?code=a%26b").unwrap());
        assert_eq!(auth_return(&url("shiori://autre?code=1")), None);
        assert_eq!(auth_return(&url("https://auth-callback/?code=1")), None);
    }
}
