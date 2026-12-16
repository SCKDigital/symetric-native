# TabBar

The app's five destinations in a floating capsule above the content: Today, History, Insights, Prepare, Settings.

`glass` under a 14px backdrop blur with `glass-lift`, `radius-pill`, inset `space-4` from the screen edges and the home indicator. Every tab is at least `size-target` (44px) tall and shares the width equally. Labels are words, not icons: five plain words are quicker to read than five symbols to decode, especially mid-flare. The current tab is `ink`, bold, on a `raised` pill with a `line-strong` edge; the others are `ink-muted`.

**It stays put.** iOS 26 lets tab bars shrink on scroll. Don't: the same five places in the same spot every time is easier on a tired brain than a bar that moves. On iOS 26, use the native tab bar where the platform draws it, coloured with these tokens and with shrink-on-scroll turned off. The consumer provides the current route.
