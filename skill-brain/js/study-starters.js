// study-starters.js — starter study pages (roadmap + tips) for the topics I'm already learning.
// Matched by the topic's NAME. A topic shows its starter until I edit it; the first edit copies
// it into my saved data (node.study), and from then on it's mine. Every other topic starts empty.
//
// Roadmap shape (like roadmap.sh): a list of big STEPS down the middle, each with small ITEMS
// branching off it. Write items as one string split by " | " to keep this file short.

const step = (title, items, done = false) =>
  ({ title, items: items.split(" | ").map((text) => ({ text, done })) });

export const STUDY_STARTERS = {
  "HTML": {
    steps: [
      step("Basics", "Document structure | Headings & paragraphs | Links & images | Lists", true),
      step("Semantic HTML", "header / nav / main / footer | article & section | Buttons vs links", true),
      step("Forms", "Inputs & labels | Validation attributes | Select & textarea", true),
      step("Accessibility", "Alt text | Landmarks | ARIA only when needed", true),
      step("Extras", "Meta tags & SEO | dialog & details | Tables for data", true),
    ],
    tips: [
      "Pick the element for its meaning, not its look: CSS handles the look.",
      "If it navigates, it's a link; if it does something, it's a button.",
      "Check a page with only the keyboard: Tab, Enter, Escape.",
    ],
  },
  "CSS": {
    steps: [
      step("Basics", "Selectors | The cascade & specificity | Box model | Units (px, rem, %, vw)"),
      step("Layout", "Flexbox | Grid | Positioning | Responsive design & media queries"),
      step("Styling", "Colours & color-mix() | Typography | Custom properties (variables)"),
      step("Motion", "Transitions | Keyframe animations | prefers-reduced-motion"),
      step("Modern CSS", ":has() | Container queries | Nesting | Cascade layers"),
    ],
    tips: [
      "Invalid CSS is silently dropped: if something does nothing, check DevTools for struck-through rules.",
      "Grid for the page layout, Flexbox for rows of things.",
      "Rebuild a small UI you like from scratch: it teaches more than tutorials.",
    ],
  },
  "JavaScript": {
    steps: [
      step("Basics", "Variables (let, const) | Types | Operators | Conditionals & loops"),
      step("Functions", "Declarations & arrows | Scope & closures | Callbacks"),
      step("Data", "Arrays & their methods | Objects | Destructuring & spread | JSON"),
      step("The browser", "DOM: find & change elements | Events | localStorage | fetch"),
      step("Async", "The event loop | Promises | async / await | Error handling"),
      step("Structure", "ES modules | Classes | Debugging in DevTools"),
    ],
    tips: [
      "Type every example yourself instead of copying it.",
      "console.log is fine, but learn breakpoints in DevTools early.",
      "Compare times from the same clock (performance.now vs rAF timestamps).",
    ],
  },
  "TypeScript": {
    steps: [
      step("Basics", "Why types | Basic types | Type inference | any vs unknown"),
      step("Shaping data", "Interfaces & type aliases | Unions & literal types | Optional props"),
      step("Functions", "Typing parameters & returns | Narrowing | Type guards"),
      step("Generics", "Generic functions | Generic types | Utility types (Partial, Pick…)"),
      step("In a project", "tsconfig | Typing a React component | Typing API responses"),
    ],
    tips: [
      "Let inference work: annotate function inputs, not every variable.",
      "A red squiggle is a bug found early, not an obstacle.",
    ],
  },
  "Next.js": {
    steps: [
      step("Foundations", "React basics first | Project setup | File-based routing (app/)"),
      step("Rendering", "Server vs client components | Layouts | Loading & error states"),
      step("Data", "Fetching on the server | Server actions | Caching & revalidation"),
      step("Building", "Images & fonts | Metadata & SEO | Route handlers (API)"),
      step("Shipping", "Environment variables | Deploying | Checking performance"),
    ],
    tips: [
      "Get comfortable with plain React before the Next.js extras.",
      "Default to server components; add 'use client' only where you need interaction.",
    ],
  },
  "Python": {
    steps: [
      step("Basics", "Variables & types | Strings | Conditionals | Loops"),
      step("Collections", "Lists | Dictionaries | Sets & tuples | Comprehensions"),
      step("Functions", "Arguments & defaults | Scope | Lambdas"),
      step("Structure", "Modules & imports | Classes | Exceptions | Files"),
      step("Ecosystem", "pip & virtual environments | Standard library tour | Testing with pytest"),
    ],
    tips: [
      "Use a virtual environment for every project.",
      "Read errors from the bottom line up: the last line says what went wrong.",
      "Automate one boring task of your own: the best first project.",
    ],
  },
  "Django": {
    steps: [
      step("Setup", "Project vs app | settings.py | Running the dev server"),
      step("Models", "Fields & relations | Migrations | The admin"),
      step("Views & URLs", "Function views | URL patterns | Templates"),
      step("Forms & users", "Forms & ModelForms | Authentication | Permissions"),
      step("APIs & shipping", "Django REST Framework | Static files | Deployment"),
    ],
    tips: [
      "The admin is a free UI for your data: use it while building.",
      "Change models, then always makemigrations + migrate.",
    ],
  },
  "SQLite": {
    steps: [
      step("Basics", "What a relational database is | Tables, rows, columns | Data types"),
      step("Queries", "SELECT & WHERE | ORDER BY & LIMIT | INSERT, UPDATE, DELETE"),
      step("Relations", "Primary & foreign keys | JOINs | GROUP BY & aggregates"),
      step("In practice", "Indexes | Transactions | Using SQLite from Python / Django"),
    ],
    tips: [
      "Use a GUI (DB Browser for SQLite) to see what your queries change.",
      "Write the SELECT first, then turn it into UPDATE or DELETE.",
    ],
  },
  "Programming logic": {
    steps: [
      step("Thinking", "Break a problem into steps | Pseudocode | Flowcharts"),
      step("Building blocks", "Variables | Conditions | Loops | Functions"),
      step("Patterns", "Counters & accumulators | Searching | Sorting by hand"),
      step("Practice", "Small exercises daily | Trace code on paper | Recursion basics"),
    ],
    tips: [
      "Solve it on paper before typing.",
      "If you can't explain the steps in plain words, the code won't work either.",
    ],
  },
  "Git & GitHub": {
    steps: [
      step("Basics", "init, add, commit | status & log | .gitignore"),
      step("Branches", "Create & switch | Merge | Resolve conflicts"),
      step("Remotes", "clone, push, pull | GitHub repos | SSH keys"),
      step("Teamwork", "Pull requests | Code review | Good commit messages"),
      step("Rescue", "restore & reset | revert | stash"),
    ],
    tips: [
      "Commit small and often, with a message that says why.",
      "git status before anything else.",
      "Never commit secrets (.env files, keys).",
    ],
  },
  "Figma": {
    steps: [
      step("Basics", "Frames | Shapes & text | Layers & groups"),
      step("Layout", "Auto layout | Constraints | Grids"),
      step("Reuse", "Components & variants | Styles & variables"),
      step("Prototype", "Links between frames | Smart animate | Sharing for feedback"),
      step("Handoff", "Dev mode | Exporting assets"),
    ],
    tips: [
      "Copy a real app screen pixel by pixel to learn auto layout.",
      "Name your layers: future you will thank you.",
    ],
  },
  "Three.js": {
    steps: [
      step("Basics", "Scene, camera, renderer | Meshes: geometry + material | The render loop"),
      step("Look", "Lights | Materials | Textures | Colour management"),
      step("Interaction", "OrbitControls | Raycasting (picking) | Resizing"),
      step("Models", "GLTF loading | Exporting from Blender | Draco compression"),
      step("Advanced", "Custom shaders (GLSL) | Post-processing & bloom | Performance"),
    ],
    tips: [
      "Change one number at a time and watch what happens.",
      "Dispose geometries and materials you remove, or memory leaks.",
      "Tone mapping belongs to the final image, not to each surface.",
    ],
  },
  "Blender": {
    steps: [
      step("Interface", "Navigation | Selecting & transforming | Shortcuts"),
      step("Modeling", "Edit mode | Extrude, inset, loop cut | Modifiers"),
      step("Materials", "Shader nodes | Principled BSDF | UV unwrapping"),
      step("Scene", "Lighting | Camera | Rendering with Eevee / Cycles"),
      step("For the web", "Low poly & clean topology | Exporting glTF | Scripting with Python"),
    ],
    tips: [
      "Learn the shortcuts early: G, R, S, Tab, E.",
      "Apply scale before exporting.",
    ],
  },
  "Using AI tools": {
    steps: [
      step("Basics", "What a language model is (and isn't) | Writing clear prompts"),
      step("For learning", "Ask it to explain, then explain back | Ask for exercises, not answers"),
      step("For coding", "Describe the goal + context | Review every change | Run the tests"),
      step("Judgement", "Check facts at the source | Keep private data private"),
    ],
    tips: [
      "Use it as a tutor: ask why, not only what.",
      "You're responsible for code you didn't write yourself: read it.",
    ],
  },
};
