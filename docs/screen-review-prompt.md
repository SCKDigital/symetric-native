# Screen review prompt

A prompt to paste into a fresh Claude session in this repo, to review a set of
screens from screenshots and mock up the fixes. It was written on 19 December
2026 from the review of the onboarding screens. Replace the bracketed part.

---

````markdown
Review the [NAME OF FLOW OR SCREENS, e.g. "Settings and its sub-screens"] as they look now, then mock up the fixes.

## Ground rules
- Don't touch the working tree or commit anything. Run `git status` and `git log origin/main..HEAD` first, and tell me if there are uncommitted changes or unpushed commits. Do all the work in a throwaway worktree of HEAD (`git worktree add --detach <scratchpad>/wt HEAD`, with node_modules linked in as a junction). Remove the junction before you remove the worktree, so the real node_modules is never deleted.
- Read these before judging anything: `docs/design-system/README.md` (shape, space, controls, accessibility, voice), the guides in `docs/design-system/guides/` that apply (first-run, states, privacy and support usually do), and `docs/brand-decisions.md`. Don't re-propose anything it lists as turned down.

## 1. Capture
- Use the web demo and `scripts/drive-demo.cjs`. Read "Screenshots without a phone" in `docs/web-demo.md`. Shoot at 390×844 at 2×.
- If the screens need a state the demo doesn't have (a new account, empty data, a setting turned off), patch the demo seed in the worktree only. Use the real new-account defaults from `supabase/migrations`, not Aisha's demo overrides. Two examples: body_available_from is 17:00, not 00:00, and body_morning_enabled is false.
- Before each shot, blur focus (or the focus ring shows) and reset scroll position. If a step fails, rerun it once before treating it as a bug, because timing flakes happen.
- Name the shots in flow order (01-…, 02-…), and make a contact sheet of all of them.
- Say plainly what the web build can't show (native pickers, push, the keyboard, haptics) and how you worked around each one.

## 2. Review
View every screen at full size, not just the contact sheet. Measure in px (halve the 2× pixels). Check:
- **Alignment.** Every screen's text sits on the 20px gutter. `space-3` (12px) is the token for a card's inset from the screen edge, but most in-app cards sit on the 20px gutter today, so report a mismatch as a question, not a fault. Card padding is 16px. Text lines up across cards. The logo's artwork has built-in padding, so line it up by its visible edge.
- **Space.** Content shouldn't float in the middle of a screen. There should be no dead areas that could hold something useful. The primary button must be visible without scrolling.
- **Cohesion.**
  - Every screen in the flow has the same header strip (section label plus Close) and the same footer: status or Back on the left, a pill button on the right, and an opt-out line under it.
  - Radii come from the tokens: card 30 (the question card), tile 22 (which most in-app cards use, though the README names it for marketing tiles), field 16, chip 15/21, pill. A radius that matches no token is a fault. Card against tile is an open question for the owner.
  - There's one style per kind of box, and no stray outlines or colours.
- **Accessibility.**
  - Targets are at least 44px, with 8px between them.
  - A selected state shows in shape as well as colour.
  - The colour dot is the only data colour in chrome.
  - Contrast follows the token notes.
  - The layout reflows at large text, works with Comfort mode's ×1.15 type, and reads correctly in Shoreline.
  - Every control a screen reader meets has a label.
  - Nothing needs a gesture.
- **Copy.** Sentence case. No middle dots, exclamation marks, blame or condition names. No streak language.
- **Guides.** Does the behaviour match the guides (one thing per screen, states, privacy notes)?

Report the findings as numbered items under Alignment, Use of space, Cohesion, Accessibility and Mismatches with the guides. Each item cites the screenshot numbers, the measurement and the rule it breaks. Keep two lists apart:
- things the code does on purpose that only look wrong (for example, the hairline borders cards keep for Shoreline), which should be left alone;
- open questions for me, rather than fixes.

Finish with the 2 or 3 changes that would fix the most screens.

## 3. Mock up (when I say go)
- Apply the fixes in the worktree as a small codemod. Write it with the Write tool, not a heredoc (heredocs eat backslashes), and normalise CRLF line endings first.
- Build "before" and "after" from the same commit, shoot both with the same steps, and make a before/after comparison sheet.
- Save the change as a `.patch` file.
- Say what you changed, what you left alone and why, and what still needs a phone to check.
- Clean up the worktree.
````
