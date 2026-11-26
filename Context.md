# Caio's Lab — Project Context

> Read this first. It holds everything decided so far about **Project List** and **Personal Skill Tracker (Skill Brain)**, so any AI assistant (or future me) can continue in VS Code without the original chat.
> Last updated: 2026-11-26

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
├── project-list/
│   └── index.html          ← Project List app (HTML + CSS + vanilla JS in one file)
└── skill-brain/
    ├── index.html          ← Skill Brain viewer (Three.js)
    ├── brain.json          ← the 3D brain model (glTF stored as JSON, ~8 MB)
    └── make_brain.py       ← Blender Python script that generates the brain model
```

### How to run
- **Project List:** double-click `project-list/index.html`. That's all.
- **Skill Brain:** it loads `brain.json` with `fetch()`, which browsers **block on `file://`**. Run a local server:
  - VS Code extension **Live Server** → right-click `index.html` → "Open with Live Server", **or**
  - terminal: `npx serve skill-brain` (or `python -m http.server` inside `skill-brain/`).
- **Rebuild the brain model:** Blender → Scripting tab → open `make_brain.py` → Run. Or: `blender --background --python make_brain.py -- brain.glb`.
  - Exports `brain.glb`. The viewer reads `brain.json` (a GLB converted to JSON because the online host doesn't serve `.glb`). For local use you can switch the viewer back to `GLTFLoader.load("./brain.glb")`, which is simpler.

### Online versions (private to me, hosted on claude.ai)
- Skill Brain: https://claude.ai/artifact/TPM6yWUuiaJTjZQPwBcmxZ
- Project List: https://claude.ai/artifact/Kizysob26C8Hsitb7rL2F4

---

## 3. Project 1 — Project List

### Idea
A slide-style list where each slide is one project: name, short description, status, and **its own list of ideas**. Buttons to add projects and add ideas.

### Status: ✅ MVP done (2026-11-26)
Features working and tested:
- One slide per project (horizontal scroll-snap carousel), ← → buttons, dots, arrow keys, swipe on phone.
- Add / edit / delete project (pop-up `<dialog>` form; custom "are you sure?" pop-up).
- Status: Idea / In progress / Done / Paused (colored pill + colored top bar).
- Ideas per project: add (Enter or "+ Idea"), tick done, delete; "X of Y done" + progress bar.
- Auto-save in `localStorage` (key: `caio-project-list`).
- **Copy backup** (copies JSON) and **Restore** (paste JSON, validated before replacing).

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

### Code map (`project-list/index.html`, script parts)
| Part | What it does |
|---|---|
| 1 `STARTER` / `STATUS` | First projects (only used when nothing is saved) and status labels/colors |
| 2 `load()` / `save()` | `localStorage` with `JSON.stringify` / `JSON.parse`, inside `try/catch` |
| 3 helpers | `$()` get by id, `el()` create element, `newId()`, `today()`, `toast()` |
| 4 `slideFor(p)` | Builds one slide (info side + ideas side) |
| 5 `render()` / `update()` | **Core pattern: change data → save → redraw everything from data** |
| 6 `goTo()` / `markNav()` | Slide navigation; slide N starts at `N × deck.clientWidth` |
| 7 form | One form adds (when `editingId === null`) or edits |
| 8 delete | Confirm dialog, then filter the project out |
| 9 backup/restore | Clipboard copy + paste-to-restore |

### Current projects in the list
1. **Personal Skill Tracker**: in progress.
2. **Project List**: in progress.
3. **Espaço Zen**: ideas: top menu that opens a side bar (Services, About us, Courses & products, Reviews, Location & contacts, FAQ); "Quero saber mais" button.
4. **Reverse Engineering**: rebuild simplified clones of Spotify, Netflix and others **and** study their system design. Purpose: learning + building my own versions instead of paying for tools. (Note: clones play my own files or free/public-domain media; licensed content still needs the real services.)

### Decided next direction
- I prefer the **"little balls" view** over slides as the main way to browse projects (see §5 Roadmap).
- No need to link Project List and Skill Brain for now.

### Practice exercises (for me)
1. Easy: add a "Blocked" status in red (`STATUS` + `<select>`).
2. Medium: show the idea count in each dot's tooltip (`title:` in `render()`).
3. Harder: a search box that jumps to the first matching project (`findIndex` + `goTo`).

---

## 4. Project 2 — Personal Skill Tracker (Skill Brain)

### Idea
My life goal is broad knowledge in many fields. A **3D hologram brain** shows big fields as brain regions. Hover a region → it pops out, lights up in its color, shows its name and %. A flashcard panel on the left shows the field, its % and its sub-fields with progress bars. Every level (big, medium, small fields) has a **% out of 100**.

### Key decision: how % works (decided)
- **Smallest items have milestones** (`done / total`) → % = done ÷ total.
- **Parents are computed automatically** = average of their children (recursion).
- **100% = "I finished my current roadmap for this field"**, not "I know everything". Adding new milestones lowers the %, which is honest: learning is forever.
- Future idea: `evidence` on milestones (link to a certificate, repo or course badge).

### Regions → fields (decided, can add more later)
| Brain region | Field | Color | Sub-fields so far |
|---|---|---|---|
| Frontal | Business | `#ffa23a` | Finances, Entrepreneurship |
| Parietal | Technology | `#ffe14d` | Programming (HTML, CSS, Programming logic), AI |
| Temporal | Society | `#5ee38a` | Politics, Geopolitics, Geography |
| Occipital | Science | `#b98bff` | Space |
| Cerebellum | Health | `#ff6b81` | Nutrition, Muscles |

Percentages in the viewer are **sample values** for now.

### Data model
```ts
type SkillNode = {
  name: string;
  done?: number;      // leaf only
  total?: number;     // leaf only
  children?: SkillNode[];
  // future: id, parentId, milestones: { text, done, evidence? }[]
};
```

### Status: ✅ Viewer v1 done (2026-11-26)
- Brain modeled after my reference image (thick rounded folds, deep grooves, striped cerebellum), generated by `make_brain.py`.
- Split into 5 clickable objects named `region_frontal`, `region_parietal`, `region_temporal`, `region_occipital`, `region_cerebellum` (+ `stem`, decoration only).
- **Sci-fi hologram** look (custom shader): see-through, glowing edges (Fresnel), moving scan lines, a sweeping light band, additive blending, projector ring under the brain.
- Drag to rotate, scroll to zoom, slow auto-rotate when idle.
- Hover → region pops out along its direction, changes to its field color, floating name tag + %; click pins it. Field buttons for phones.

### Tech
- **Three.js 0.170** (ES modules from jsDelivr via an import map), **OrbitControls**, **GLTFLoader**, **three-mesh-bvh 0.8.3** (fast mouse picking).
- **Blender 5.x Python (`bpy`)** to generate the model. In the script: subdivided spheres, per-vertex noise (`abs(noise)` + `sqrt` → round folds and thin grooves), anatomical grooves (Sylvian fissure, central sulcus), regions split by `region_of(point)` rules, Decimate to reduce triangles.

### Code map (`skill-brain/index.html`)
| Part | What it does |
|---|---|
| 1 `FIELDS` | The skill tree per region |
| 2 `percent(node)` | Recursive roll-up |
| 3 `showCard(key)` | Fills the left flashcard panel (uses `textContent`, safe) |
| 4 scene | Scene, camera, renderer, lights, OrbitControls, resize |
| 5 `hologramMaterial()` | Custom shader: Fresnel edges, scan lines, sweep, field-color blend (`uAmount`) |
| 6 `loadBrain()` | Fetch `brain.json` → rebuild GLB in memory → `loader.parse`; set pop direction per region |
| 7 raycasting | Mouse "laser" against **invisible hitboxes on layer 1** |
| 8 `frame()` | Animation loop: easing `amount += (target - amount) * 0.12`, name tag position |

### Bugs we hit and lessons
1. **Blender script took 10+ min.** Reading `v.normal` after moving vertices made Blender recompute all normals every time. Fix: read all normals once first. *Lesson: watch for heavy work hidden inside loops.*
2. **Hover flicker.** A popped-out region moved away from the cursor, so the cursor hit another region, which popped out, and so on. Fix: raycast against invisible, never-moving copies (layer 1). *Lesson: when something flickers, look for output feeding back into input.*
3. **`.glb` not served by the host** → stored as JSON + rebuilt in memory. Draco compression was skipped (needs a third-party decoder file).
4. Region borders are straight lines (fine for now; could be curved later).

---

## 5. Roadmap (SMART)

| # | Step | Done when… | Target |
|---|---|---|---|
| A | **Skill Tracker editable** | I can add fields and milestones in the app, tick them, see % update up the tree, data saved in `localStorage` | ~1 week |
| B | **Skill Brain "small balls"** | Click a lobe → camera flies in, rest fades → sub-fields orbit as glowing balls (size = field size, brightness = %) → click a ball to go deeper → "← back" button | ~1–2 weeks |
| C | **Project List "small balls" view** | Projects as floating 3D balls (color = status), zoom with the mouse, click a ball → its slide opens. Slides stay as the detail view | ~1–2 weeks |
| D | Animation polish | Ideas from §6 below, one at a time | ongoing |
| E | Optional: move to **Next.js + TypeScript + React Three Fiber**; later **Supabase** if I want sync across devices | — | later |

Order: **A before B** (the balls need real data). C can reuse B's ball code.

---

## 6. Animation and interaction ideas (backlog)

**Project List**
- 3D card tilt following the mouse (parallax), with a glare moving across the card.
- Slide transitions with depth (old slide shrinks and fades back, new one flies in).
- Ticking an idea: checkbox "pop", text line draws across, progress bar fills with a glow.
- 100% of ideas done → small confetti or particle burst in the status color.
- Counters that count up (`0 → 4 projects`) on load.
- Cursor glow / spotlight following the mouse on the dark background.
- Keyboard shortcuts: `N` new project, `I` focus the idea box, `/` search.
- **Balls view:** balls float gently (bobbing), hover = grow + glow + name label, ideas orbit their project as tiny moons, lines connect related projects, click = camera flies to the ball and the slide slides in.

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
- Commit to GitHub after each working feature (small commits with clear messages).
- Test on desktop and phone width; check the browser console for errors.
