# Caio's Lab — Project Context

> Read this first. It holds everything decided so far about **Project List** and **Personal Skill Tracker (Skill Brain)**, so any AI assistant (or future me) can continue in VS Code without the original chat.
> Last updated: 2026-12-12 (Constellation finished; **Skill Brain rebuilt**: my Blender brain with my hologram.js look, hover = field colour, editable fields, constellations of topics, starter roadmap; later: dive-into-the-brain transition, path card with Back/Forward, "+ New field")

---

## 1. About me and how I want to work

- **Who:** Caio, Software Engineering student (Uniasselvi, 2nd semester), also studying on DIO and Alura. Main tools: VS Code, GitHub, Figma, Next.js/TypeScript, Django/SQLite.
- **Goal of these projects:** build useful personal tools **and learn** while doing it.
- **How the assistant should help:**
  - Give code in **small parts** and explain what each block or function does **in simple words**, with examples.
  - Explain step by step, in detail; ask me questions often; always include examples of **how to get better** (exercises, hints).
  - Plans should follow the **SMART** method (Specific, Measurable, Achievable, Relevant, Time-bound).
- **Where it runs:** mostly on my **PC** (desktop browser). Phone support is a bonus.
- **Design style:** dark "lab console" look shared by both apps. Background `#04070c`, cards `#0a111b`, lines `#1a2a3d`, text `#e6f2ff`, muted `#8ba3bd`, hologram cyan `#4fd6ff`. Fonts: **Chakra Petch** (titles) + **Inter** (body).

---

## 2. Folder structure

```
caio-lab/
├── Context.md              ← this file
├── PROMPT.md               ← the phased plan for improving Project List (Phases 0–7, see §3)
├── .gitignore              ← .DS_Store, node_modules/, .vscode/
├── project-list/
│   ├── index.html          ← HTML: top bar, Slides view, Balls view, dialogs + Three.js import map
│   ├── styles.css          ← design tokens (§3 "Design system") + all components
│   └── js/                 ← ES modules (see §3 code map)
│       ├── main.js         ← starting point: form, delete, backup/restore, mute, hover blips, starts everything
│       ├── data.js         ← data only: STARTER, STATUS, load/save, shared `state`, newId, today
│       ├── dom.js          ← page helpers: $, el, toast
│       ├── slides.js       ← Slides view: draw, update(), navigation, tick animation, openSlide()
│       ├── views.js        ← switches Slides ⇄ Balls, project buttons (chips), lazy-loads balls.js
│       ├── menu.js         ← the "⋯" header menu (Sound, Copy backup, Restore)
│       ├── balls.js        ← Balls view: Three.js scene (only downloaded when Balls opens)
│       ├── spotlight.js    ← cursor glow
│       ├── sound.js        ← Web Audio blips + mute
│       ├── countup.js      ← animated numbers (count-up)
│       └── texts.js        ← UI text constants (my exercise)
└── skill-brain/            ← rebuilt 2026-12-11 (see §4)
    ├── index.html          ← full-page 3D stage, title, ⋯ menu, panel, dialogs + Three.js import map
    ├── styles.css          ← same tokens/look as Constellation
    ├── js/
    │   ├── main.js         ← starts everything; navigation, editing, backup/restore/reset; loads scene.js separately
    │   ├── data.js         ← the skill tree: load/save, % roll-up, find/pathTo, add/rename/remove/setLevel/addField
    │   ├── roadmap.js      ← the STARTER roadmap (5 fields, hard + soft skills, my progress pre-marked)
    │   ├── panel.js        ← the side panel (progress path, Back/Forward, %, topics, level switch, add/rename/delete)
    │   ├── scene.js        ← Three.js: hologram brain (hologram.js look), field regions, constellations of topic stars, labels
    │   ├── brain-model.js  ← region anchors + the BACKUP brain built in code (used only if brain.glb can't load)
    │   ├── menu.js         ← ⋯ menu (copied from Constellation)
    │   └── dom.js          ← $, el, toast, reducedMotion
    ├── 3D Brain Hologram.blend ← MY Blender model (the source of the brain's shape)
    ├── brain.glb           ← the brain the app loads (3.2 MB), exported from the .blend (4 meshes + Sulci colour)
    ├── brain.json          ← OLD Blender model (8 MB), no longer used
    └── make_brain.py       ← OLD Blender script, no longer used
```

### Git / GitHub
- Repo: **github.com/Caioreischoffer/Project-organizer** (public), branch `main`.
- Commit after each phase with a conventional message: `feat(...)`, `fix(...)`, `refactor(...)` (lowercase, no leading space).

### How to run
- **Project List:** needs a local server now (ES modules are blocked on `file://`): VS Code **Live Server** → right-click `project-list/index.html` → "Open with Live Server". Double-clicking no longer works.
  - Opens in the **Balls** view (my preferred view); the toggle remembers the last view. Balls needs internet the first time (Three.js comes from jsDelivr); offline it shows a message and the project buttons still work.
  - Extra `localStorage` keys (separate from the project data): `caio-project-list-view` (slides/balls), `caio-project-list-muted` ("1"/"0").
  - ⚠️ `localStorage` is per address: data saved under `file://` is not visible on Live Server (`http://127.0.0.1:5500`). To move it: open the old single-file version (`git show 93253c4:project-list/index.html > old.html`, double-click it) → Copy backup → Restore in the Live Server version.
  - Tip: turn on VS Code **File → Auto Save** (unsaved files caused confusion several times).
- **Skill Brain:** ES modules too, so **Live Server** → right-click `skill-brain/index.html` → "Open with Live Server". The brain's shape is my Blender model, loaded from `brain.glb` and turned into particles (Blender itself isn't needed to run it). The 3D needs internet the first time (Three.js from jsDelivr); without it (or without WebGL) the panel still works as a full 2D roadmap.
  - Saved in `localStorage` key `caio-skill-brain` (the starter roadmap is saved on the first visit).

### Online versions (private to me, hosted on claude.ai)
- Skill Brain: https://claude.ai/artifact/TPM6yWUuiaJTjZQPwBcmxZ
- Project List: https://claude.ai/artifact/Kizysob26C8Hsitb7rL2F4 (⚠️ still the old single-file MVP, without Phases 0–7)

---

## 3. Project 1 — Constellation (was "Project List")

### Idea
A slide-style list where each slide is one project: name, short description, status, and **its own list of ideas**. Buttons to add projects and add ideas.

**Name (decided 2026-12-11): Constellation.** Active projects float as glowing balls on the main pedestal; **finished projects rise into the sky as gold stars**, connected by lines in the order I finished them, so over time my finished work literally draws a constellation. Reopening a project brings its star back down to the pedestal. The folder is still `project-list/` and the storage key is still `caio-project-list` (renaming them would break links and saved data). Alternatives considered: Asterism, Orrery, Starmap, Polaris.

### Status: ✅ All phases of PROMPT.md done (2026-12-11)
MVP done 2026-11-26, phases 0–2 by me with the assistant teaching, phases 3–7 finished by the assistant on 2026-12-11. Features working and tested:
- One slide per project (horizontal scroll-snap carousel), ← → buttons, dots, arrow keys, swipe on phone.
- Add / edit / delete project (pop-up `<dialog>` form; custom "are you sure?" pop-up).
- Status: Idea / In progress / Done / Paused (colored pill + colored top bar).
- Ideas per project: add (Enter or "+ Idea"), tick done, delete; "X of Y done" + progress bar.
- Auto-save in `localStorage` (key: `caio-project-list`).
- **Copy backup** (copies JSON) and **Restore** (paste JSON, validated before replacing).
- **Animated checkboxes** (Phase 1): box pops (1 → 1.25 → 1), a line draws across the text (cyan while drawing, then fades to the status color), progress bar slides + glows. Unticking reverses it.
- **Count-up numbers** (Phase 2): header counts and "X of Y done" count up (~600 ms, ease-out) on load and from the old value on every change.
- **Cursor spotlight** (Phase 3): soft cyan glow follows the mouse (CSS variables, updated once per frame), hidden on touch screens.
- **Depth transition** (Phase 4): cards shrink back, fade and turn slightly as they leave; the new one comes forward. Done with a CSS **scroll-driven animation** (`animation-timeline: view(inline)`), so arrows, dots, keys and swipe all get it. Older browsers show flat slides.
- **Sound** (Phase 5): Web Audio blips (hover, tick two-note, untick, confirm, open), rate-limited, unlock on the first click; **mute button** saved.
- **Balls view** (Phase 6): toggle **Slides | Balls**. One hologram ball per project (colour = status, size = ideas), floating/bobbing, slow auto-rotate, drag/zoom (OrbitControls). Hover → grows + glows + name tag + **idea moons** (done = bright). Click → camera flies in → that project's slide "arrives". **← Back to balls** (or Esc) flies back out. Keyboard/phone: project buttons under the stage do the same.
- Header says "1 project" (singular) correctly (my Phase 2 exercise, finished).

**Improvement round (2026-12-11, from my own idea list):**
- **Colours:** Idea = purple, **In progress = green**, Paused = grey, **Done = gold** (stars).
- **Done area:** finished projects leave the slide deck and go to a **Done shelf** under the slides (with **Reopen** and Edit). Each active card has a **Mark done** button. In Balls, done projects are **stars in the sky**; when a project changes status, its ball **flies** between the pedestal and the sky (1.4 s).
- **Full-page 3D:** the Balls view fills the whole page; the header and a bottom panel (hint, legend, project chips in one sideways-scrolling row with an edge fade) float on top. The page doesn't scroll in Balls view.
- **Fewer buttons:** header = `Slides | Balls`, `⋯` menu (Sound ✓, Copy backup, Restore backup…), `+ New project`. Idea rows show ✎ and × only on hover/keyboard focus (always on touch screens).
- **Edit an idea:** ✎ or double-click → input; Enter or clicking away saves, Escape cancels, empty text is ignored.
- **Long idea lists:** the list scrolls inside the card (up to ~46% of the screen) with a thin scrollbar in the project colour, soft shadows at the top/bottom edge when there's more, and an **All / Open / Done** filter (with counts) once a project has 6+ ideas. Ticking an idea while filtered keeps it visible until the filter changes.
- **Data:** one new **optional** field, `doneAt: "YYYY-MM-DD"`, set when a project is marked done and removed when reopened. Old data without it still works (shown as "Finished earlier").

**Round 3 (2026-12-11, my feedback + a sketch):**
- All visible text says **star/stars** instead of ball/balls (toggle = `Slides | Stars`, "← Back to stars", hint, legend). Internal names (`balls.js`, view value `"balls"` in localStorage) stay, so saved settings keep working.
- **Colours changed again:** Idea = **white** (`#eef3ff`, drawn 1.7× brighter in 3D so it doesn't look grey), **In progress = purple** (`#b98bff`), Paused = darker grey (`#6f819a`), Done = gold.
- **Order everywhere = In progress → Idea → Paused** (then Done in the sky). Inside a group the saved order is kept (`byStatus` in data.js, stable sort). Editing a project's status keeps that project in view.
- **Layout (from my sketch):** title block in the **top-left corner**; buttons top-right about two fingers (~3 cm) from the edge; in the Stars view the hint, the legend row and the project buttons are **stacked in the bottom-left corner**.
- `+ New project` has **no filled background** (outline "accent" button).
- **No ring/pedestal**, and **no glows behind the stars**: soft radial gradients showed up as a visible circle on my screen. The Stars view is pure black with a 3D starfield (1,800 faint + 140 brighter background stars in slightly different tints). The cursor spotlight is off in the Stars view.
- Tests after round 3: 253 checks, 0 failures.
- **Stripes/banding fix:** the hologram's scan lines (`sin(y*40)`) became thick dark stripes on big, close spheres, which looked like a glitch on my screen. They're removed; the spheres are now smooth with a glowing rim. The sphere shader and the halo texture also add **dithering** (a tiny random ±½ colour step per pixel), which hides the visible "steps" smooth dark gradients can show on 8-bit screens. *Lesson: an effect that looks good small can look broken big; check visuals zoomed in, too.*
- All motion is off with `prefers-reduced-motion: reduce` (colour fades stay, as the motion guide recommends).

### Design system (tokens in `styles.css` §1)
- **Colour:** `--bg #04070c`, `--surface #0a111b` (cards), `--surface-2 #0d1724` (controls/rows), `--surface-inset #060c14` (inputs), `--track`, `--dot`, `--line #1a2a3d`, `--line-strong`; text `--ink #e6f2ff`, `--ink-2 #c3d4e6`, `--dim #8ba3bd`; accents `--holo #4fd6ff`, `--on-holo`, `--danger #ff6b81`; status `--idea #eef3ff` (white), `--doing #b98bff` (purple), `--done #ffd166` (gold), `--paused #6f819a` (dark grey) (balls.js reads these too, one source of truth). Background `--bg #010205`; the Stars view is `#000`. Spacing: `--corner` (left/bottom-left, 16–28 px) and `--edge` (right, up to 3 cm).
- **Type:** `--font-display` Chakra Petch, `--font-body` Inter, sizes `--text-xs..lg`. **Space:** `--sp-1..8` (4px steps), `--gutter`. **Shape:** `--r-sm 8 / md 10 / lg 16 / xl 20 / pill`, `--control-h 44px`. **Motion:** `--dur-fast 150ms`, `--dur 300ms`, `--dur-slow 600ms`, `--ease-out`.
- **Components:** button (default/primary/ghost/danger/icon), segmented toggle (+ small variant for the idea filter), popup menu, status pill, progress bar, card (status bar + faint scan lines), idea row (hover actions, inline edit), scrolling idea list, nav dots/arrows, Done shelf card, full-page stage + ball tag, floating panel, legend, chips, dialog, toast.
- **Reduced motion rule:** motion is opted in with `@media (prefers-reduced-motion: no-preference)` nested inside the rule (no global "0.01ms" hack).

### Phased plan (from PROMPT.md) and where we are
Rules: vanilla JS (no React), Three.js 0.170 via import map for 3D, keep `localStorage` key + project shape, change data → save → render, `textContent` only, respect reduced motion, 60 fps with 30+ projects, don't touch `skill-brain/`. The assistant works in small steps, explains simply, asks 1–2 check questions + gives 1 exercise per phase, gives the commit message, and **stops after each phase for my "ok"**.

| Phase | What | Status | Commit |
|---|---|---|---|
| 0 | Split into ES modules (`data`, `dom`, `slides`, `main`) + git init | ✅ done | `3fb2670` |
| 1 | Satisfying checkboxes (pop, strike line, glowing bar) | ✅ done | `7d705ff` |
| 2 | Count-up numbers | ✅ done | `70baee6` |
| 3 | Cursor spotlight (cyan glow follows the mouse, rAF-throttled, hidden on touch) | ✅ done | (not committed yet) |
| 4 | Depth transition between slides (old card shrinks back, new comes forward) | ✅ done | (not committed yet) |
| 5 | Soft Web Audio blips + mute button (saved), rate-limited, start after first click | ✅ done | (not committed yet) |
| 6 | **Balls view** (Three.js): toggle Slides / Balls, ball per project (color = status, size = ideas), bobbing, hover grow + glow + label + idea moons, click → camera flies in → slide opens, "← Back to balls", hologram style, no hover flicker | ✅ done | (not committed yet) |
| 7 | Wrap up: test desktop/phone/reduced motion/mute, fix bugs, update this file | ✅ done | (not committed yet) |

**Test results after the improvement round (2026-12-11):** 229 automated checks, 0 failures, 0 page errors: core (31 / 30 reduced), Balls (28 / 28), new features (48 / 48), 40 projects (13), phone width (3). Frame work with 40 projects on this PC's *software* renderer: 2–4 ms median (the previous version measured 1.6–2 ms under the same conditions), with spikes in *both* versions caused by the software renderer, so check real smoothness in a normal browser (DevTools → Performance).

**Earlier test results (2026-12-11):** 130 automated checks, 0 failures, 0 page errors: core features (31; 30 with reduced motion), new features (28 + 28 reduced), 40-project stress test (13; frame work ≈ 0.7 ms median, 0.9 ms p90 on a software GPU, budget 16.7 ms), phone width 390 px (no horizontal overflow). Not testable automatically: how the sounds *sound* and how the motion *feels* — check by ear/eye.

### Data model
```js
{
  id: "p1",
  title: "Personal Skill Tracker",
  description: "…",
  status: "idea" | "doing" | "done" | "paused",
  created: "2026-11-26",
  ideas: [ { id: "i1", text: "…", done: false } ]
}
```

### Code map (`project-list/js/`)
| File | What's inside | Notes |
|---|---|---|
| `data.js` | `STARTER`, `STATUS`, `load()`, `save()`, **`state`** `{ projects, current, editingId }`, `newId()`, `today()`, `isDone()`, `activeProjects()`, `doneProjects()`, `setStatus(p, status)` (stamps/removes `doneAt`); `state.current` is an index into `activeProjects()` | Other modules can't reassign an imported variable, so shared data lives in the `state` object (`state.projects = …` works) |
| `dom.js` | `$()` get by id, `el()` create element, `toast()` | No data here |
| `slides.js` | `slideFor(p)`, `ideaRow()`, `startEdit()`, `filterBar()`, Done shelf (`renderShelf`, `markDone`, `reopen`), `render()`, `redraw()`, **`update()`** (save + redraw + `projects-changed` event), `goTo()`, `openSlide()`, `openDoneCard()`, `markNav()`, `animateToggle()`, `initSlides({ onEdit })` | Gets `openForm` as a **callback** from main.js (avoids a circular import). Icons are built with DOM methods (no `innerHTML`) |
| `menu.js` | `initMenu()`, `closeMenu({ delay })` | Popover + invoker command (`commandfor`), `focusgroup="menu"` with a fallback, ArrowDown/Home/End, hover = focus, closes on outside focus |
| `countup.js` | `countUp(node, key, to)` | A `Map` remembers the last number shown per key (`"projects"`, `"done:p1"`…) because `render()` makes new elements |
| `main.js` | Add/edit form, delete confirm, backup/restore, mute button, hover blips, then starts sound, spotlight, slides, views | Loaded by `<script type="module">` |
| `views.js` | `setView("slides" \| "balls")`, chips, `openFromBall()`, Esc/back handling, `loadBalls()` (dynamic `import()`) | Listens for the `projects-changed` event that `update()` dispatches, so Balls refreshes without slides.js knowing about it |
| `balls.js` | `init()`, `show(projects, { returnFrom, keepCamera })`, `hide()`, `highlight(id)`, `flyTo(id)` | Parts: settings, layout (Fibonacci spiral for the pedestal + `skyLayout` arc for done stars), hologram shader + halo, scene (+ constellation lines), build balls (remembers `lastHome` so moved balls fly), hover, moons, camera flight, show/hide, loop, mouse/touch. Pixel ratio capped at 1.5× because the canvas is full-page |
| `spotlight.js` | `initSpotlight()` | Mouse only; one CSS update per frame |
| `sound.js` | `initSound()`, `blip(name)`, `isMuted()`, `setMuted()` | Oscillator → gain envelope → master (low-pass) → speakers; per-sound minimum gap |
| `texts.js` | `EMPTY_IDEAS_TEXT` | |

**Core pattern:** change data → `update()` (save → redraw everything from data). Animations are added *on top* of the redraw without changing this.

### Current projects in the list
1. **Personal Skill Tracker**: in progress.
2. **Project List**: in progress.
3. **Espaço Zen**: ideas: top menu that opens a side bar (Services, About us, Courses & products, Reviews, Location & contacts, FAQ); "Quero saber mais" button.
4. **Reverse Engineering**: rebuild simplified clones of Spotify, Netflix and others **and** study their system design. Purpose: learning + building my own versions instead of paying for tools. (Note: clones play my own files or free/public-domain media; licensed content still needs the real services.)

### Bugs we hit and lessons (Project List)
1. **Animations didn't play after `render()`.** New elements appear already in their final state. Fix in `animateToggle()`: transitions off (`.no-anim`) → jump to the old state → force a reflow (`void row.offsetWidth`) → transitions on → new state.
   - Two hidden "style flushes" broke it first: `box.focus()` and `goTo()` reading `deck.clientWidth`. The browser saw "new → old → new" and cancelled the animation.
   - *Lesson: reading a size or moving focus makes the browser apply styles right then; when an animation "doesn't happen", look for an early flush.*
2. **`requestAnimationFrame` pauses in background tabs.** Don't make the final state depend on it (that's why the tick uses a reflow, not rAF).
3. **"-439 projects".** `countUp` mixed `performance.now()` with the rAF timestamp (different moments), giving a negative `t`. Fix: take `start` from the first frame + clamp `t` to 0..1. *Lesson: compare times from the same clock.*
4. **CSS lessons from my exercises:** invalid CSS is silently dropped (DevTools shows it struck through); a normal CSS variable can't be animated unless registered with `@property`; **specificity** beats "further down wins" (`.ideas li.done .txt` beat the reduced-motion `.ideas .txt` rule); `if` can't go inside function arguments, so use a ternary `cond ? a : b`.
5. **Testing:** headless Edge (no Node/Python on this PC) with a tiny PowerShell static server. With `--virtual-time-budget` the clock is simulated: almost no frames → no rAF, no smooth scrolling, **no scroll events**, View Transitions stall. Better: run in **real time** and hold the page's `load` event with an image from a second tiny server that answers after N seconds, so `--dump-dom` waits for the test. WebGL works headless with `--use-angle=swiftshader --enable-unsafe-swiftshader`. Headless windows can't be narrower than ~500 px, so test phone width with a 390 px iframe.
6. **View Transition errors.** A second `startViewTransition()` skips the first and its `ready` promise rejects → "Uncaught (in promise)" in the console. Fix: `vt.ready.catch(() => {})` (the views still switch).
7. **Balls hover flicker avoided by design.** Hitboxes are invisible spheres on layer 1 that stay at the ball's *home* position and never grow; they're sized `radius + float range`. (Same lesson as Skill Brain: output must not feed back into input.)
8. **Hidden views have zero width.** The deck's scroll handler and ResizeObserver would compute "slide 0" while Balls is showing; both now ignore events when `deck.clientWidth === 0`.
9. **Smooth scroll is motion too:** `goTo()` passes `behavior: "smooth"` explicitly, which ignores the CSS reduced-motion rule, so it now checks `prefers-reduced-motion` itself.
10. **Stale scroll reports.** On a slow device a `scrollsnapchange` can arrive while a button-started smooth scroll is still travelling, and it reported the *old* slide (the dot jumped back). Fix: `goTo()` remembers `scrollTarget`; `syncFromScroll()` ignores reports until the deck arrives, unless the user grabs the deck (pointerdown/wheel/touchstart).
11. **Turning an animation OFF made scrolling slower.** The scroll-driven depth animation gives each card its own compositor layer, so scrolling doesn't repaint the cards. Measure before "optimizing".
12. **Specificity again:** `.legend-note{display:none}` lost to `.legend li{display:flex}`; fixed with `.legend .legend-note`.
13. **Computed custom properties resolve `var()`:** `getComputedStyle(el).getPropertyValue("--s")` returns `#5ee38a`, not `var(--doing)` (a wrong test expectation, not an app bug).
14. **Measure regressions with an A/B, not memory:** a frame-time "regression" turned out to be the machine being slower that day; serving the previous commit (`git archive`) next to the new one under the same conditions showed the real difference.

### Decided next direction
- I prefer the **"little balls" view** over slides as the main way to browse projects (Phase 6 above = Roadmap C, ✅ done; it's the default view).
- No need to link Project List and Skill Brain for now.

### Practice exercises (for me)
1. Easy: add a "Blocked" status in red (`STATUS` + `<select>` + a `--blocked` token).
2. Medium: show the idea count in each dot's tooltip (`title:` in `render()`).
3. Medium: sort the Done shelf by name instead of finish date (`doneProjects()` in data.js).
4. Harder: a search box that jumps to the first matching project (`findIndex` + `goTo`).
5. Harder: confetti / a particle burst in gold when I press "Mark done".

---

## 4. Project 2 — Skill Brain (Personal Skill Tracker)

### Idea
My life goal is broad knowledge in many fields. Skill Brain is **the map of everything I want to study**: a glowing 3D hologram brain where each region is a big **field** (Business, Technology…). Opening a field turns it into a **constellation**: the field in the centre, its topics as stars around it, joined by lines. Each star opens into its own sub-topics (Technology → Software → Web development → HTML…), as deep as I want. Every topic has a **% out of 100** that rolls up the tree. It covers **hard and soft skills**, and fields I want to study in the future can be added.

### Status: ✅ Rebuilt 2026-12-11 (built by the assistant, my decisions)
Decisions (asked 2026-12-11): **editable fields** (add my own; the brain splits into as many regions), **3 progress levels**, **starter roadmaps filled in**, **built for me**.
- **New brain, generated in code** (`brain-model.js`), styled after my reference image (dark glowing blue hologram with bright fold outlines). Two hemispheres from stretched spheres (flat inner wall, flatter bottom, lower temporal lobe, tapering back), wide rounded **noise folds** + the big anatomical grooves (Sylvian fissure, central sulcus), cerebellum with fine horizontal folds, soft tapered brainstem. The old Blender model looked wrong ("like a nut sack"), so `brain.json` / `make_brain.py` are no longer used.
- **Now my own Blender brain (2026-12-11, later):** `scene.js` loads `brain.glb` (exported headless from `3D Brain Hologram.blend`: hemispheres, cerebellum, brainstem, with the `Sulci` attribute as vertex colour). The code-generated brain stays as a backup if the file fails to load.
- **Look = my `hologram.js` ("Brain Hologram"), ported into `scene.js` (2026-12-12):** the same shader as `createBrainHologram()`: blue body `#1e7bff`, violet Fresnel rim `#b46bff`, glowing sulci lines `#bff4ff`, **neural pulses** running through the folds, a slow **scan band**, far side dimmed to 22%, additive (One/One) blending. Plus ~5000 cyan **sparkles** on the surface (3000 on phones), cyan **dust** and 14 warm orange **sparks** around it, a gentle hover bob, navy background `#020814`, bloom (0.55 / 0.4 / threshold 0.4), plain sRGB output (no AgX). `hologram.js` itself is untouched (it expects `brain-draco.glb`; the app uses `brain.glb`, same meshes).
  - Added for the app: the region under the mouse (or its label) turns its **field colour**: body, rim and lines.
  - Tried and dropped the same day: a particle brain of outlined triangles (one per sub-skill), first in field colours, then in hologram colours. It felt strange; I preferred the solid hologram.
- **Regions:** one per field, computed **per pixel** in the shader (nearest of up to 10 anchor directions, mirrored so each region covers both halves: frontal, parietal, temporal, occipital, cerebellum, then more). Hover a region (or its label) → it lights up in the field colour; click → opens the field. Labels show only the field's **name** (the % lives on the card); as the brain turns they **glide** from one side of their region to the other and fade on the far side, instead of jumping.
- **"Going into the brain" (2026-12-12):** clicking a region, a field label, a star or a row flies the camera **into** the clicked spot (0.55 s, ease-in) while the old view fades, then the new view appears and the camera keeps moving forward onto it from deeper (0.8 s, ease-out), so it reads as one flight. Going back is the reverse: pull out, then come out of the brain/star. Reduced motion = instant swap.
- **Star mode:** the brain moves far back and fades; the open topic is a bright centre star with its children on a ring (two rings if more than 10), joined by lines. Star size = how much is inside it; brightness/glow = %. Labels are real **buttons** (keyboard + screen readers); leaf labels show the level dot + "Learning · 50%". Clicking any star dives into it: a branch opens its constellation, a leaf opens its **study page**.
- **Study page (2026-12-12)** — a topic with no sub-topics is a "study place": a full page that fades in over the dimmed sky after the dive (the left card steps aside). Header: ← Back · path (Brain › Technology › … › CSS) · Forward →. Then the level switch, "x of y roadmap items done", and a nudge ("Every step is ticked. Mark it as Mastered") when ticks and level disagree.
  - **Roadmap, roadmap.sh style:** big **steps** on a glowing line down the middle, small **items** branching left/right on dashed arms; click an item to tick it (✓ + strike-through); a step whose items are all ticked fills with the field colour. "Edit roadmap" adds/removes steps and items. Phones: one column, line on the left, items in reading order.
  - **Tips** (add/remove) and **My notes** (a textarea that saves itself 0.4 s after I stop typing, without redrawing, so the cursor never jumps).
  - **"Too big? Break it down"**: adding a sub-topic turns it into a branch (its own constellation).
  - **Starters** (`study-starters.js`): roadmaps + tips for the 14 topics I'm learning/mastered (HTML, CSS, JavaScript, TypeScript, Next.js, Python, Django, SQLite, Programming logic, Git & GitHub, Figma, Three.js, Blender, Using AI tools), matched by name. Shown until my first change, which copies it into `node.study`; every other topic starts empty with "Start a roadmap".
  - Leaf rows in the panel open the study page when clicked anywhere (not just the › arrow); the level switch stays on the row.
- **Panel = the progress path (left; bottom sheet on phones):** no background, just a glowing light-blue outline (`--card-line: #C8D9E3`). On top, a **vertical path** Brain → Business → Finance showing how deep I am, dots and connectors lit in the **field colour** (Society = green); earlier steps are clickable. Then **← Back / Forward →**, description, big %, counts (mastered / learning / to start), topic rows (branches open with ›; leaves get a **Not started / Learning / Mastered** switch), add / rename (✎) / delete (× with confirm).
- **"+ New field"** (top right, next to ⋯; a square "+" on phones): opens a small dialog; the new field gets an unused colour and its own brain region (up to 10).
- **Navigation:** Back / Esc = one level up (from a study page: back to its constellation). **Forward** works like a browser: it redoes the levels I just backed out of, and is cleared when I open something new. The old "Drag to rotate…" hint bar is gone.
- **⋯ menu:** Copy backup, Restore backup…, Reset to starter roadmap… (with confirm).
- The 3D loads **separately**: without WebGL/internet the panel is a full 2D roadmap.
- The camera centres the 3D in the free area next to the panel (`setViewOffset`), and stands farther back on narrow screens; labels never leave the screen.

### Key decision: how % works
- Leaves have a **level**: 0 = Not started (0%), 1 = Learning (50%), 2 = Mastered (100%).
- **Parents = average of their children** (recursion, `percent(node)` in data.js). A branch with no children = 0%.
- **100% = "I finished my current roadmap for this field"**, not "I know everything". Adding topics lowers the %, which is honest: learning is forever.
- Future idea: `evidence` on topics (link to a certificate, repo or course badge).

### Starter roadmap (`roadmap.js`, ~210 topics, all editable)
| Field | Colour | Top-level topics |
|---|---|---|
| Business | `#ffa23a` | Finance, Entrepreneurship, Marketing, Sales, Management & strategy, Economics, Soft skills |
| Technology | `#ffe14d` | Software (fundamentals, web, back end, databases, 3D, UI/UX, mobile, DevOps, engineering, security), Artificial intelligence, Data, Hardware, Emerging tech, Soft skills |
| Society | `#5ee38a` | Politics, Geopolitics, Geography, History, Philosophy & ethics, Psychology, Languages, Culture & arts |
| Science | `#b98bff` | Mathematics, Physics, Space, Chemistry, Biology, Earth science, Scientific method |
| Health | `#ff6b81` | Nutrition, Muscles & fitness, Sleep & recovery, Mental health, Body knowledge, Lifestyle |

Pre-marked: HTML = Mastered; Learning = CSS, JavaScript, TypeScript, Next.js, Python, Django, SQLite, Programming logic, Git & GitHub, Figma, Three.js, Blender, Using AI tools. The Technology description comes from the definition I pasted (software = intangible, hardware = tangible).

### Data model (`localStorage` key `caio-skill-brain`: an array of fields)
```ts
type SkillNode = {
  id: string;
  name: string;
  note?: string;          // short description
  color?: string;         // fields only
  level?: 0 | 1 | 2;      // leaves only (ignored once it has children)
  children?: SkillNode[];
  study?: {               // leaves: the study page (only stored after my first change)
    steps: { title: string; items: { text: string; done: boolean }[] }[];
    tips: string[];
    notes: string;
  };
};
```

### Code map (`skill-brain/js/`)
| File | What's inside |
|---|---|
| `data.js` | `state { fields, path, selected }`, `load/save`, `percent`, `brainPercent`, `leafCount`, `find`, `pathTo`, `pathNodes/currentNode/currentField`, `setLevel`, `rename`, `addChild`, `addField`, `remove`, `resetToStarter`, `studyOf` / `editStudy` / `studyProgress` |
| `study-starters.js` | `STUDY_STARTERS`: starter roadmap steps + tips by topic name, written with `step(title, "a \| b \| c")` |
| `study.js` | the study page: `render` (header, roadmap, tips, notes, break it down), edit mode, quiet notes saving, focus kept across redraws (`data-key`) |
| `roadmap.js` | `STARTER_FIELDS` built with a tiny helper `t(name, children | level, note)` |
| `brain-model.js` | Perlin `noise`, settings (FOLD_FREQ, FOLD_DEPTH, GROOVE_W, FOLD_ROUND, WIGGLE, SEGMENTS), `ANCHORS` + `regionOf` + `anchorPoint`, `hemisphere`, `cerebellum`, `brainstem`, `buildBrain` |
| `scene.js` | hologram shader ported from hologram.js (per-pixel regions + hover colour), sparkles/dust/sparks (`makePointsMaterial`, `makeSparkles`, `makeDust`), star shader, dithered halo, starfield, `init`, `resize` (view offset + distance), `sync` (rebuild when the view/data changes), dive transition (`focusFor`, `startDive`, `finishSwap`, `animateDive`), `buildSky`, labels, picking, loop |
| `panel.js` | `render` (brain level / node level), progress path + Back/Forward, level switch, inline rename, rows, add form, `focusTitle`, `focusRow`, `countAll` |
| `main.js` | `refresh` / `update`, `nav` (home, open, back, forward + `forwardStack`), `edit` (setLevel, add, addField, rename, remove + confirm, study), New field dialog, Esc, menu actions, loads `scene.js` with `import()` |

### Bugs we hit and lessons
1. *(v1)* **Blender script took 10+ min**: reading `v.normal` after moving vertices recomputed all normals each time. *Lesson: watch for heavy work hidden inside loops.*
2. *(v1)* **Hover flicker** from regions popping out under the mouse. v2 avoids it by design: the brain never moves under the cursor; picking uses simple invisible ellipsoids on layer 1.
3. **Jagged "electric" fold edges**: a `sqrt` fold profile made sharp creases. Fix: a smooth dip (`1 - smoothstep`, squared): round tops AND round groove bottoms.
4. **Stair-step region borders**: one region per vertex follows the triangles. Fix: compute the region per pixel in the fragment shader.
5. **"null" showing in the panel**: `replaceChildren(..., null)` prints "null". Fix: a `fill()` helper that skips empty parts.
6. **Performance**: ~130k double-sided additive triangles ran at ~5 fps in headless software rendering; lowering the mesh detail (the folds are wide now) gave ~13 fps there, with the same look. Real GPUs are much faster.
7. **Phone framing**: a side view of a brain is ~1.5× wider than tall; the free area on a phone is the strip between the title and the bottom sheet. Camera distance and the star ring now adapt to that area.
8. **Web brain too bright/blue vs Blender**: tone mapping each transparent layer separately lifted every faint layer. Fix: render the whole scene in linear HDR and apply AgX **once** at the end (EffectComposer + OutputPass), like Blender. *Lesson: tone mapping belongs to the final image, not to each surface.*
9. **Bloom turned the whole screen grey**: the hologram's light is HDR (lines/edges reach ~4), so a threshold of 0.55 made almost everything glow. Fix: threshold 2.4. *Lesson: in HDR, "bright" means above 1.*
10. **Clicks on the brain's edge missed**: the invisible click ellipsoids were smaller than the Blender mesh near its outline. Fix: made them 10% bigger.
11. **I rebuilt the look from the wrong source**: I matched the .blend's MAT_Hologram, but my real "Brain Hologram" was `hologram.js` (empty when I first looked, filled in later). *Lesson: when the user names a source ("Brain Hologram"), re-check that file before rebuilding from another one.*
12. **Level changes didn't show on the stars right after a dive**: `sync` skipped rebuilding while any flight was running, and nothing rebuilt it after. Fix: only the flight's first half has no stars, and that half builds fresh anyway, so always rebuild when there are stars. *Lesson: "skip while animating" needs a "catch up after", or it shouldn't skip.*
13. **Notes vs redraws**: the page redraws on every change (tick, add tip), which would rebuild the notes box and drop text typed in the last 0.4 s. Fix: any waiting notes are saved first, at the start of every redraw. Also `Object.assign(el, { dataset: {} })` throws in a module (dataset is read-only); set `el.dataset.key` instead.

---

## 5. Roadmap (SMART)

| # | Step | Done when… | Target |
|---|---|---|---|
| A | ✅ **Skill Tracker editable** (done 2026-12-11) | I can add fields and topics in the app, set levels, see % update up the tree, data saved in `localStorage` | done |
| B | ✅ **Skill Brain "small stars"** (done 2026-12-11) | Click a region → the brain moves back and fades → topics appear as a constellation of stars (size = how much is inside, glow = %) → click a star to go deeper → "← Back" / Esc | done |
| C | ✅ **Project List "small balls" view** (= Phase 6 of PROMPT.md, done 2026-12-11) | Projects as floating 3D balls (color = status), zoom with the mouse, click a ball → its slide opens. Slides stay as the detail view | done |
| D | Animation polish | Ideas from §6 below, one at a time | ongoing |
| E | Optional: move to **Next.js + TypeScript + React Three Fiber**; later **Supabase** if I want sync across devices | — | later |

A, B and C are done. Possible next steps: D (polish, e.g. a camera fly-in to the clicked region, sounds like Constellation, a "focus" topic list of what I'm learning now), `evidence` links on topics, and E (Next.js / Supabase sync between PC and phone).

---

## 6. Animation and interaction ideas (backlog)

**Project List**
- 3D card tilt following the mouse (parallax), with a glare moving across the card.
- ✅ Slide transitions with depth (old slide shrinks and fades back, new one flies in). *(Phase 4)*
- ✅ Ticking an idea: checkbox "pop", text line draws across, progress bar fills with a glow. *(Phase 1)*
- 100% of ideas done → small confetti or particle burst in the status color.
- ✅ Counters that count up (`0 → 4 projects`) on load. *(Phase 2)*
- ✅ Cursor glow / spotlight following the mouse on the dark background. *(Phase 3)*
- Keyboard shortcuts: `N` new project, `I` focus the idea box, `/` search.
- ✅ **Balls view:** balls float gently (bobbing), hover = grow + glow + name label, ideas orbit their project as tiny moons, click = camera flies to the ball and the slide slides in. *(Phase 6)* ✅ Lines now connect the done stars (constellation). Still open: lines connecting *related* active projects (needs a "related" field in the data first).
- ✅ Full-page 3D, Done shelf + stars, edit idea, ⋯ menu, long-list scrolling/filter *(improvement round)*.
- ✅ Subtle sounds with a mute button. *(Phase 5)*

**Skill Brain**
- "Boot-up" intro: brain draws itself line by line (scan from bottom to top) on load.
- Floating particles / dust around the hologram; projector ring pulses.
- Flicker/glitch for a split second on hover (hologram feel).
- Card numbers count up; bars fill in sequence.
- Subtle sounds (hover blip, click), with a mute button.
- Milestone completed → the region pulses brighter for a moment.

---

## 7. Conventions

- Plain, well-named functions, **one job each**; numbered `PART` comments in big files.
- Data first: change the data → save → re-render. Never edit the screen directly.
- Put text on the page with `textContent` (not `innerHTML`) for anything that comes from data.
- ES modules: one job per file; share data through the `state` object; pass functions as callbacks instead of importing in a circle.
- Every animation needs a `prefers-reduced-motion: reduce` override (watch specificity!).
- Commit to GitHub after each working feature (small commits with clear messages).
- Test on desktop and phone width; check the browser console for errors.
