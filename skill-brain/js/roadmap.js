// roadmap.js — the STARTER roadmap: what Caio wants to learn, field by field.
// Used only the first time (nothing saved yet). Everything here can be edited in the app.
//
// How to read it:
//   t("Name", [children])        a topic with sub-topics
//   t("Name", 0 | 1 | 2)         a topic you can tick: 0 = not started, 1 = learning, 2 = mastered
//   t("Name", children, "note")  an optional short description
// Leaves without a number start at 0.

const t = (name, kids = 0, note = "") => {
  const node = { name };
  if (note) node.note = note;
  if (Array.isArray(kids)) node.children = kids;
  else node.level = kids;
  return node;
};

export const STARTER_FIELDS = [
  // =========================================================== BUSINESS
  { name: "Business", color: "#ffa23a",
    note: "Creating, running and growing ventures: money, markets, people and strategy, plus the soft skills that make it work.",
    children: [
      t("Finance", [
        t("Personal finance", [t("Budgeting"), t("Emergency fund"), t("Investing basics"), t("Taxes basics")]),
        t("Accounting", [t("Bookkeeping"), t("Financial statements"), t("Cash flow")]),
        t("Corporate finance", [t("Unit economics"), t("Valuation"), t("Fundraising")]),
      ], "Understanding, managing and growing money, personal and in a company."),
      t("Entrepreneurship", [
        t("Idea validation", [t("Customer interviews"), t("MVP"), t("Product-market fit")]),
        t("Business models", [t("Lean canvas"), t("Pricing"), t("Revenue models")]),
        t("Legal basics", [t("Company types"), t("Contracts"), t("Intellectual property")]),
      ], "Turning an idea into a working business."),
      t("Marketing", [
        t("Branding"),
        t("Digital marketing", [t("SEO"), t("Content marketing"), t("Social media"), t("Paid ads")]),
        t("Copywriting"),
        t("Marketing analytics"),
      ]),
      t("Sales", [t("Prospecting"), t("Persuasion"), t("Negotiation"), t("CRM")]),
      t("Management & strategy", [
        t("Strategy frameworks", [t("SWOT"), t("Porter's five forces"), t("Competitive advantage")]),
        t("Project management", [t("Agile & Scrum"), t("OKRs & goals")]),
        t("Product management"),
        t("Operations"),
      ]),
      t("Economics", [t("Microeconomics"), t("Macroeconomics"), t("Behavioral economics")]),
      t("Soft skills", [
        t("Leadership"), t("Communication"), t("Public speaking"), t("Decision making"),
        t("Time management"), t("Emotional intelligence"), t("Networking"),
      ], "The people skills behind every business skill."),
    ] },

  // =========================================================== TECHNOLOGY
  { name: "Technology", color: "#ffe14d",
    note: "Applying scientific and conceptual knowledge to practical goals: tools, systems, methods and the know-how behind them. Split here into software (intangible) and hardware (tangible).",
    children: [
      t("Software", [
        t("Programming fundamentals", [t("Programming logic", 1), t("Data structures"), t("Algorithms"), t("Clean code"), t("Git & GitHub", 1)]),
        t("Web development", [
          t("HTML", 2), t("CSS", 1), t("JavaScript", 1), t("TypeScript", 1), t("React"), t("Next.js", 1),
          t("Accessibility"), t("Web performance"),
        ], "Building sites and web apps: the front end people see and use."),
        t("Back end", [t("Python", 1), t("Django", 1), t("Node.js"), t("APIs (REST & GraphQL)"), t("Authentication")]),
        t("Databases", [t("SQL"), t("SQLite", 1), t("PostgreSQL"), t("Data modeling"), t("NoSQL")]),
        t("3D & graphics", [t("Three.js", 1), t("Shaders (GLSL)"), t("Blender", 1)]),
        t("UI / UX design", [t("Figma", 1), t("UX research"), t("Design systems"), t("Typography & color")]),
        t("Mobile apps", [t("React Native"), t("Flutter")]),
        t("DevOps & cloud", [t("Linux & terminal"), t("Docker"), t("CI/CD"), t("Cloud hosting"), t("Monitoring")]),
        t("Software engineering", [t("Software architecture"), t("System design"), t("Testing"), t("Code review")]),
        t("Security", [t("Web security (OWASP)"), t("Cryptography basics"), t("Network security")]),
      ], "Programs, algorithms and methods: everything you can't touch."),
      t("Artificial intelligence", [
        t("Using AI tools", 1), t("Prompting"),
        t("Machine learning", [t("Supervised learning"), t("Neural networks"), t("Model evaluation")]),
        t("Math for ML", [t("Linear algebra"), t("Statistics"), t("Calculus")]),
        t("LLM apps & agents"), t("AI ethics"),
      ]),
      t("Data", [t("Data analysis"), t("Spreadsheets"), t("pandas"), t("Data visualization"), t("Statistics for data")]),
      t("Hardware", [
        t("Computer architecture", [t("CPU & memory"), t("How computers work"), t("Operating systems")]),
        t("Electronics", [t("Circuits basics"), t("Arduino"), t("Raspberry Pi"), t("Sensors")]),
        t("Networks", [t("Internet & TCP/IP"), t("DNS & HTTP"), t("Wi-Fi & routers")]),
        t("Robotics"), t("Internet of Things"),
      ], "Machines and devices: everything you can touch."),
      t("Emerging tech", [t("Blockchain"), t("Quantum computing"), t("AR / VR"), t("Biotech & nanotech")]),
      t("Soft skills", [t("Problem solving"), t("Reading documentation"), t("Learning how to learn"), t("Technical writing"), t("Teamwork")]),
    ] },

  // =========================================================== SOCIETY
  { name: "Society", color: "#5ee38a",
    note: "How people live together: power, places, the past, ideas and culture.",
    children: [
      t("Politics", [t("Political systems"), t("Political ideologies"), t("Brazilian politics"), t("Law & constitution")]),
      t("Geopolitics", [t("International relations"), t("Global powers"), t("Conflicts & alliances"), t("Latin America")]),
      t("Geography", [t("Physical geography"), t("Human geography"), t("Climate & environment"), t("Maps & GIS")]),
      t("History", [t("Ancient history"), t("Medieval history"), t("Modern history"), t("History of Brazil"), t("History of technology")]),
      t("Philosophy & ethics", [t("Logic"), t("Ethics"), t("Philosophy of mind"), t("Great thinkers")]),
      t("Psychology", [t("Social psychology"), t("Cognitive biases"), t("Motivation")]),
      t("Languages", [t("English"), t("Spanish"), t("Writing in Portuguese")]),
      t("Culture & arts", [t("Literature"), t("Music"), t("Cinema"), t("Art history")]),
    ] },

  // =========================================================== SCIENCE
  { name: "Science", color: "#b98bff",
    note: "Understanding how the universe works, from numbers to galaxies.",
    children: [
      t("Mathematics", [
        t("Algebra"), t("Geometry & trigonometry"), t("Calculus"), t("Linear algebra"),
        t("Probability & statistics"), t("Discrete math"),
      ]),
      t("Physics", [
        t("Mechanics"), t("Electricity & magnetism"), t("Thermodynamics"), t("Waves & optics"),
        t("Modern physics", [t("Relativity"), t("Quantum mechanics")]),
      ]),
      t("Space", [t("Solar system"), t("Stars & galaxies"), t("Cosmology"), t("Space exploration")]),
      t("Chemistry", [t("General chemistry"), t("Organic chemistry"), t("Biochemistry")]),
      t("Biology", [t("Cells & genetics"), t("Evolution"), t("Human body"), t("Ecology")]),
      t("Earth science", [t("Geology"), t("Meteorology"), t("Oceans")]),
      t("Scientific method", [t("Experiments"), t("Reading papers"), t("Critical thinking")]),
    ] },

  // =========================================================== HEALTH
  { name: "Health", color: "#ff6b81",
    note: "Taking care of body and mind so everything else is possible.",
    children: [
      t("Nutrition", [t("Macronutrients"), t("Micronutrients"), t("Meal planning"), t("Hydration"), t("Supplements")]),
      t("Muscles & fitness", [t("Strength training"), t("Hypertrophy"), t("Mobility & stretching"), t("Cardio"), t("Workout programming")]),
      t("Sleep & recovery", [t("Sleep hygiene"), t("Recovery"), t("Stress management")]),
      t("Mental health", [t("Mindfulness & meditation"), t("Emotional regulation"), t("Habits & discipline")]),
      t("Body knowledge", [t("Anatomy"), t("Physiology"), t("Injury prevention"), t("First aid")]),
      t("Lifestyle", [t("Daily routines"), t("Digital wellbeing"), t("Longevity")]),
    ] },
];
