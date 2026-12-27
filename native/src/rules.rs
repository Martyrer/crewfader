use std::collections::HashSet;

pub const SYSTEM_SOUNDS: &str = "system-sounds";

/// Prefix for apps that hide which program they are.
pub const UNNAMED: &str = "pid:";

/// Mixer apps replay sound that is already mixed, friends and content together.
/// Changing them would apply the balance twice, or to the wrong side.
const MIXERS: [&str; 9] = [
    "elgato.wavelink.exe",
    "wavelink.exe",
    "wavelinkseservice.exe",
    "voicemeeter.exe",
    "voicemeeter_x64.exe",
    "voicemeeterpro.exe",
    "voicemeeterpro_x64.exe",
    "voicemeeter8.exe",
    "voicemeeter8x64.exe",
];

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Group {
    Friends,
    Content,
    LeftAlone,
}

/// How loud each side plays, where 1.0 is the level the user set.
#[derive(Clone, Copy)]
pub struct Levels {
    pub friends: f32,
    pub content: f32,
}

#[derive(Default)]
pub struct Rules {
    friends: HashSet<String>,
    left_alone: HashSet<String>,
}

impl Rules {
    pub fn new(friends: Vec<String>, left_alone: Vec<String>) -> Self {
        let lowercase = |ids: Vec<String>| ids.iter().map(|id| id.to_lowercase()).collect();
        Self { friends: lowercase(friends), left_alone: lowercase(left_alone) }
    }

    /// The hidden volume an app should have, or nothing if it is not ours to change.
    /// An app that is left alone from now on gets its own level back once.
    pub fn level(&self, app: &str, levels: Levels, lowered: bool) -> Option<f32> {
        match self.group(app) {
            Group::Friends => Some(levels.friends),
            Group::Content => Some(levels.content),
            Group::LeftAlone => lowered.then_some(1.0),
        }
    }

    fn group(&self, app: &str) -> Group {
        if MIXERS.contains(&app) || self.left_alone.contains(app) {
            Group::LeftAlone
        } else if self.friends.contains(app) {
            Group::Friends
        } else {
            Group::Content
        }
    }
}

/// Whether it makes sense to offer the app in settings.
pub fn is_choice(app: &str) -> bool {
    !MIXERS.contains(&app) && !app.starts_with(UNNAMED)
}

#[cfg(test)]
mod tests {
    use super::*;

    const LEVELS: Levels = Levels { friends: 0.25, content: 0.5 };

    /// The level of an app that was not lowered before, and of one that was.
    fn levels(app: &str) -> [Option<f32>; 2] {
        let friends = vec!["Discord.exe".into(), "both.exe".into()];
        let rules = Rules::new(friends, vec!["Both.exe".into()]);
        [false, true].map(|lowered| rules.level(app, LEVELS, lowered))
    }

    #[test]
    fn listed_apps_are_friends_whatever_their_case_and_the_rest_is_content() {
        assert_eq!(levels("discord.exe"), [Some(0.25); 2]);
        assert_eq!(levels("game.exe"), [Some(0.5); 2]);
        assert_eq!(levels(SYSTEM_SOUNDS), [Some(0.5); 2]);
    }

    #[test]
    fn leaving_alone_wins_over_friends_and_only_undoes_our_own_change() {
        assert_eq!(levels("both.exe"), [None, Some(1.0)]);
    }

    #[test]
    fn mixers_are_left_alone_and_not_offered_in_settings() {
        for mixer in ["elgato.wavelink.exe", "voicemeeter.exe", "voicemeeter8x64.exe"] {
            assert_eq!(levels(mixer)[0], None, "{mixer}");
            assert!(!is_choice(mixer), "{mixer}");
        }
    }

    #[test]
    fn apps_without_a_name_are_not_offered_in_settings() {
        assert!(!is_choice(&format!("{UNNAMED}1234")));
        assert!(is_choice("game.exe"));
    }
}
