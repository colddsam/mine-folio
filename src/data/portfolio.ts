// ─────────────────────────────────────────────────────────────
//  All portfolio content lives here. Every section reads from these objects.
//  Sources: résumé and CV, LinkedIn, GitHub (repos and the profile README), Medium,
//  Instagram, and the design and certificate folders. Checked December 2026.
// ─────────────────────────────────────────────────────────────

export type BlockName =
  | "grass_top" | "grass_side" | "dirt" | "stone" | "deepslate" | "sand" | "gravel" | "bedrock"
  | "obsidian" | "cobble" | "lava" | "water" | "log_side" | "log_top" | "leaves" | "planks"
  | "glow" | "bookshelf"
  | "coal_ore" | "iron_ore" | "gold_ore" | "diamond_ore" | "emerald_ore" | "redstone_ore" | "lapis_ore" | "amethyst_ore"
  | "deep_coal_ore" | "deep_iron_ore" | "deep_gold_ore" | "deep_diamond_ore" | "deep_emerald_ore"
  | "deep_redstone_ore" | "deep_lapis_ore" | "deep_amethyst_ore"
  | "snow" | "snow_side" | "ice" | "sandstone" | "cactus_side" | "spruce_log" | "spruce_leaves" | "cherry_log" | "cherry_leaves"
  | "camera";

export const profile = {
  name: "Samrat Kumar Das",
  handle: "colddsam",
  role: "ML engineer, full-stack developer and graphic designer",
  // One sentence that says what you do and for whom.
  intro:
    "I build AI-powered web products end to end, from the model and the API to the last pixel, and I design posters, T-shirts and lettering on the side.",
  location: "Kolkata, India",
  available: true,
  availabilityNote: "Software developer at Accenture. Open to side projects, open source and hackathon teams.",
  email: "sam@colddsam.com",
  resumeUrl: "https://drive.google.com/file/d/1PdT7z_OTmuz3gs02nRsrAx9_efc6rstA/view?usp=sharing",
  socials: [
    { label: "GitHub", href: "https://github.com/colddsam" },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/colddsam/" },
    { label: "Instagram", href: "https://www.instagram.com/colddsam/" },
    { label: "Medium", href: "https://colddsam.medium.com" },
    { label: "X", href: "https://x.com/colddsam" },
  ],
};

export const about = {
  paragraphs: [
    "I'm Samrat, a developer and designer from Kolkata who likes building things people actually use.",
    "I studied Electronics and Communication Engineering at Narula Institute of Technology and spent those years at hackathons, shipping machine-learning models, health monitors and web apps with whoever would team up. Today I'm a software developer at Accenture.",
    "Outside work I build AI products like Cold Scout and Do-Whatever-You-Like, publish small open-source packages, and design for communities such as GDG Durgapur and Hack4Bengal. Away from the keyboard I'm usually out with a camera.",
  ],
  stats: [
    { label: "Public repos", value: 58 },
    { label: "Hackathons", value: 8 },
    { label: "Certifications", value: 8 },
  ],
  // shown as the player's "status effects"
  traits: ["Ships side projects", "Hackathon regular", "Letters in Bengali", "Camera in the bag"],
};

export type Skill = { name: string; level: number; ore: BlockName; note: string };
export const skillGroups: { id: string; label: string; skills: Skill[] }[] = [
  {
    id: "ai",
    label: "AI and ML",
    skills: [
      { name: "Python", level: 90, ore: "gold_ore", note: "Models, APIs, scrapers, packages" },
      { name: "LLM agents and RAG", level: 82, ore: "diamond_ore", note: "Oracle and Google certified" },
      { name: "Gemini and Llama 3", level: 84, ore: "deep_diamond_ore", note: "Truth Guardian, Cold Scout" },
      { name: "TensorFlow", level: 74, ore: "redstone_ore", note: "CNNs, LSTMs, image APIs" },
      { name: "OpenCV", level: 72, ore: "lapis_ore", note: "ModeYOLO, number plates" },
      { name: "XGBoost and NLP", level: 70, ore: "deep_redstone_ore", note: "Stress scores, sentiment" },
    ],
  },
  {
    id: "web",
    label: "Web",
    skills: [
      { name: "React", level: 88, ore: "diamond_ore", note: "React 19, Vite, Capacitor" },
      { name: "Next.js", level: 86, ore: "deep_diamond_ore", note: "App Router, built this site" },
      { name: "TypeScript", level: 84, ore: "lapis_ore", note: "Strict, end to end" },
      { name: "Tailwind CSS", level: 88, ore: "emerald_ore", note: "Plus Sass when needed" },
      { name: "FastAPI", level: 86, ore: "emerald_ore", note: "Backends for most projects" },
      { name: "Node.js", level: 74, ore: "iron_ore", note: "APIs and an npm package" },
    ],
  },
  {
    id: "ship",
    label: "Ship and design",
    skills: [
      { name: "PostgreSQL", level: 74, ore: "lapis_ore", note: "With Supabase and Redis" },
      { name: "Docker", level: 70, ore: "iron_ore", note: "Render, Vercel, compose" },
      { name: "Azure and OCI", level: 72, ore: "deep_iron_ore", note: "Azure Administrator Associate" },
      { name: "Java and Spring Boot", level: 60, ore: "coal_ore", note: "Learning it at Accenture" },
      { name: "Git", level: 85, ore: "coal_ore", note: "GitHub Actions too" },
      { name: "Graphic design", level: 90, ore: "amethyst_ore", note: "Lettering, merch, infographics" },
    ],
  },
];

export type Project = {
  title: string;
  blurb: string;
  details: string;
  tags: string[];
  year: string;
  block: BlockName; // texture used as the project's "item"
  live?: string;
  code?: string;
  /** a screenshot of the live site (or the product's own art), shown as its preview */
  preview?: string;
  rarity: "common" | "rare" | "epic" | "legendary";
};
export const projects: Project[] = [
  {
    title: "Do-Whatever-You-Like",
    blurb: "One free website with 160+ tools for everyday digital chores.",
    details:
      "Convert and compress files, edit PDFs, images and video with captions, download public media, translate and clean text. No sign-up and no watermarks; most tools run in the browser, so files never leave the device.",
    tags: ["Next.js 16", "FastAPI", "TypeScript", "Python"],
    year: "2026",
    block: "diamond_ore",
    live: "https://do-whatever-you-like.colddsam.com",
    code: "https://github.com/colddsam/do-whatever-you-like",
    preview: "/previews/dwyl.webp",
    rarity: "legendary",
  },
  {
    title: "Cold Scout",
    blurb: "An autonomous AI sales rep that finds, qualifies and emails local businesses.",
    details:
      "Discovers businesses on Google Places, scrapes their sites with Playwright, scores them against an ideal customer profile with Llama 3, then sends personalised emails, tracks replies and follows up. Logo and brand designed by me too.",
    tags: ["FastAPI", "React 19", "PostgreSQL", "Llama 3", "Docker"],
    year: "2026",
    block: "emerald_ore",
    live: "https://coldscout.colddsam.com",
    code: "https://github.com/colddsam/coldscout",
    preview: "/previews/coldscout-banner.webp",
    rarity: "legendary",
  },
  {
    title: "Truth Guardian",
    blurb: "AI fake-news checking for text, images and social posts.",
    details:
      "Paste a claim, a link or a screenshot and get a score, a verdict and the sources behind it. Runs as a web app, a Streamlit app and a Chrome extension that checks posts where you read them.",
    tags: ["Next.js", "Gemini", "FastAPI", "Chrome extension"],
    year: "2025",
    block: "amethyst_ore",
    live: "https://truthguardian.vercel.app",
    code: "https://github.com/colddsam/Truth-Guardian",
    preview: "/previews/truth.webp",
    rarity: "epic",
  },
  {
    title: "Health Mate",
    blurb: "A low-cost health monitor and emergency alert system for rural clinics.",
    details:
      "Sensors on a NodeMCU read blood oxygen, heart rate and ECG and stream them over FastAPI to live Chart.js dashboards. XGBoost estimates stress from the readings. Took 4th place at HackFest'24, IIT (ISM) Dhanbad.",
    tags: ["NodeMCU", "FastAPI", "XGBoost", "React", "Chart.js"],
    year: "2024",
    block: "redstone_ore",
    live: "https://robusta-healthmate.vercel.app",
    code: "https://github.com/colddsam/Health-Care-System",
    preview: "/previews/health.webp",
    rarity: "epic",
  },
  {
    title: "Blog Automation",
    blurb: "A pipeline that picks a topic, writes the post and publishes it on its own.",
    details:
      "Gemini drafts the article, Unsplash supplies the cover, and the Medium and Hashnode APIs publish it. GitHub Actions runs it on a schedule, hands-free.",
    tags: ["Gemini API", "Hashnode API", "Unsplash", "GitHub Actions"],
    year: "2024",
    block: "lapis_ore",
    code: "https://github.com/colddsam/Blog-Automation",
    rarity: "rare",
  },
  {
    title: "ModeYOLO",
    blurb: "A Python package for preparing image datasets for YOLO training.",
    details:
      "Colour-space transforms and dataset modification in one call, published on PyPI. One of three packages I maintain, alongside LocalStore on PyPI and trending-products on npm.",
    tags: ["Python", "OpenCV", "PyPI"],
    year: "2024",
    block: "gold_ore",
    live: "https://pypi.org/project/modeyolo/",
    code: "https://github.com/colddsam/ModeYOLO",
    rarity: "rare",
  },
  {
    title: "Sketchbook",
    blurb: "My previous portfolio: part digital sketchbook, part résumé.",
    details: "Hand-drawn doodles, paper textures and smooth page motion, built with Next.js and Framer Motion.",
    tags: ["Next.js", "Framer Motion", "TypeScript"],
    year: "2026",
    block: "cherry_leaves",
    live: "https://sketch.portfolio.colddsam.com",
    code: "https://github.com/colddsam/sketchbook-portfolio",
    preview: "/previews/sketchbook.webp",
    rarity: "rare",
  },
  {
    title: "Travel with Gemini",
    blurb: "Upload a photo of a place and learn where it is and what to do there.",
    details: "Built at HackNITR 5.0, NIT Rourkela. A React site that asks Gemini to recognise the destination, wrapped with Ionic Capacitor into a mobile app.",
    tags: ["React", "Gemini", "Capacitor"],
    year: "2024",
    block: "water",
    code: "https://github.com/colddsam/Travel-Website-using-Gemini",
    rarity: "common",
  },
];

export type Publication = { title: string; venue: string; year: string; href?: string; kind: string; summary: string };
export const publications: Publication[] = [
  {
    title: "Assessing the Effectiveness of a Temperature Sensor for Detection and Identification of a Faulty LED Strip Panel",
    venue: "2025 IEEE 6th India Council International Subsections Conference (INDISCON)",
    year: "2025",
    href: "https://ieeexplore.ieee.org/document/11252215",
    kind: "Paper",
    summary: "First author. A DS18B20 temperature sensor and an ESP8266 NodeMCU spot dim or dead street lights: when a light runs cold three days in a row, the system emails maintenance so it can be found and replaced.",
  },
  {
    title: "Deep Learning Approach for the Detection of Skin Cancer: SK-HAM-CNN",
    venue: "Proceedings of Advanced Analytical and Computational Electronics, ISBN 978-93-89817-97-3",
    year: "2023",
    kind: "Paper",
    summary: "My first paper, written with my college team: a convolutional network trained on the HAM10000 skin-lesion images to catch melanoma early.",
  },
  {
    title: "Building a Sign Language Detection System with MediaPipe: Bridging Python and JavaScript",
    venue: "Medium",
    year: "2023",
    href: "https://colddsam.medium.com/building-a-sign-language-detection-system-with-mediapipe-bridging-python-and-javascript-8a5f50818dbb",
    kind: "Article",
    summary: "How to detect sign-language gestures with MediaPipe in Python and wire the model into a web app with JavaScript, from the hackathon project that started it.",
  },
  {
    title: "Unveiling the Secrets of Neural Networks: A Comprehensive Guide for Beginners",
    venue: "Medium",
    year: "2024",
    href: "https://colddsam.medium.com/unveiling-the-secrets-of-neural-networks-a-comprehensive-guide-for-beginners-911cc970780d",
    kind: "Article",
    summary: "What neurons, layers and training actually do, for people meeting neural networks for the first time. Published by my Blog Automation pipeline.",
  },
];

export type Achievement = { title: string; detail: string; year: string; icon: BlockName; tier: "task" | "goal" | "challenge" };
export const achievements: Achievement[] = [
  { title: "4th place, HackFest'24", detail: "IIT (ISM) Dhanbad, with Health Mate, our rural health monitor", year: "2024", icon: "gold_ore", tier: "challenge" },
  { title: "Distinction, Smart Bengal Hackathon", detail: "For the health monitoring prototype, Govt. of West Bengal", year: "2024", icon: "emerald_ore", tier: "challenge" },
  { title: "Two research papers", detail: "IEEE INDISCON 2025 as first author, and SK-HAM-CNN on skin cancer detection in 2023", year: "2025", icon: "diamond_ore", tier: "challenge" },
  { title: "OCI Generative AI Professional", detail: "Oracle Cloud Infrastructure 2025 certification", year: "2026", icon: "redstone_ore", tier: "goal" },
  { title: "Gemini Enterprise Agent Development", detail: "Certified Partner Specialist, Google Cloud", year: "2026", icon: "lapis_ore", tier: "goal" },
  { title: "Azure Administrator Associate", detail: "Microsoft certification", year: "2026", icon: "iron_ore", tier: "goal" },
  { title: "Three more Oracle AI badges", detail: "AI Foundations, Agentic AI and Fusion AI Agent Studio", year: "2026", icon: "amethyst_ore", tier: "task" },
  { title: "2nd place, Entrepreneurship Camp", detail: "A water dispenser that heats and cools, with the college EDC and DSTBT, West Bengal", year: "2022", icon: "gold_ore", tier: "goal" },
  { title: "Campus Ambassador", detail: "E-Cell, IIT Madras, 2022 to 2023", year: "2023", icon: "redstone_ore", tier: "task" },
  { title: "Hackathon trail", detail: "House of Hackers, Hack4Bengal 2.0, HackNITR 5.0, Fastest Coder, SRM 4.0, Build for Bharat", year: "2023", icon: "coal_ore", tier: "task" },
  { title: "Three packages published", detail: "ModeYOLO and LocalStore on PyPI, trending-products on npm", year: "2024", icon: "emerald_ore", tier: "task" },
];

/* ───────── videos: the jukebox ─────────
   From youtube.com/@colddsamdev. `youtubeId` is the part after `v=`; with it the real thumbnail
   shows and the video plays inline. `scene` only picks the disc's label colour. */
export type Video = { title: string; youtubeId?: string; href: string; length: string; views?: string; scene: "plains" | "cave" | "nether" | "ocean" };
export const channelUrl = "https://www.youtube.com/@colddsamdev";
export const videos: Video[] = [
  { title: "Do-Whatever-You-Like: free online tools, no sign-up", youtubeId: "Ff1S_6-91dk", href: "https://www.youtube.com/watch?v=Ff1S_6-91dk", length: "1:17", scene: "plains" },
  { title: "He's in every one of my best photos. We've never met.", youtubeId: "mOKHVazMQ-8", href: "https://www.youtube.com/watch?v=mOKHVazMQ-8", length: "1:05", scene: "ocean" },
  { title: "I used a \"free\" photo resizer… now everything I own is from Chile", youtubeId: "nQuSpsnAGns", href: "https://www.youtube.com/watch?v=nQuSpsnAGns", length: "1:07", scene: "nether" },
  { title: "In this town, everybody goes out partying… except me", youtubeId: "zi_sFV7zud4", href: "https://www.youtube.com/watch?v=zi_sFV7zud4", length: "1:06", scene: "cave" },
  { title: "I resigned as my family's tech support", youtubeId: "_Yc13n7DUhM", href: "https://www.youtube.com/watch?v=_Yc13n7DUhM", length: "1:06", scene: "plains" },
];

/* ───────── designs: the gallery wall ─────────
   Typographic posters from instagram.com/p/Cm0bIhUP6qM (a 10-slide carousel, 2022).
   w and h are the image's pixel size (or its ratio) so each piece keeps its shape. */
export type Design = { src: string; title: string; context: string; year: string; w: number; h: number };
export const designs: Design[] = [
  { src: "/designs/lettering-01.webp", title: "Obohela", context: "“Time moves on, and neglect moves with it”", year: "2022", w: 1, h: 1 },
  { src: "/designs/lettering-02.webp", title: "Ekla cholo re", context: "Tagore's “walk alone”, lettered", year: "2022", w: 1, h: 1 },
  { src: "/designs/lettering-03.webp", title: "Sob alo nibhe jay", context: "“Every light fades into the dark”", year: "2022", w: 1, h: 1 },
  { src: "/designs/lettering-04.webp", title: "Raat jaga tara", context: "“Only the sleepless stars know what loneliness means”", year: "2022", w: 1, h: 1 },
  { src: "/designs/lettering-05.webp", title: "I will make you trust me", context: "English type collage", year: "2022", w: 1, h: 1 },
  { src: "/designs/lettering-06.webp", title: "Sob choritro kalponik noy", context: "“Not every character is fiction”", year: "2022", w: 1, h: 1 },
  { src: "/designs/lettering-07.webp", title: "God of the new world", context: "Fan poster lettering", year: "2022", w: 1, h: 1 },
  { src: "/designs/lettering-08.webp", title: "Thambena kothara", context: "“The words won't stop: the struggle of the young”", year: "2022", w: 1, h: 1 },
  { src: "/designs/lettering-09.webp", title: "Amar buk jure jontrona", context: "“Pain across my chest, a smile across my lips”", year: "2022", w: 1, h: 1 },
  { src: "/designs/lettering-10.webp", title: "Swapno jokhon jontrona dey", context: "“When dreams hurt, reality shows you people”", year: "2022", w: 1, h: 1 },
];

/* ───────── journey: milestones, oldest first ─────────
   Each one is a station on the minecart line in the Journey section. */
export type Milestone = { year: string; title: string; detail: string; place?: string; icon: BlockName };
export const journey: Milestone[] = [
  { year: "2021", title: "Started engineering", detail: "Began a B.Tech in Electronics and Communication Engineering at Narula Institute of Technology.", place: "Agarpara", icon: "bookshelf" },
  { year: "2022", title: "Wrote my first programs", detail: "A Pokémon card page, a Spotify clone and a Python voice assistant. Took 2nd place at the college Entrepreneurship Awareness Camp.", icon: "grass_side" },
  { year: "2022", title: "Campus Ambassador, IIT Madras", detail: "Represented E-Cell IIT Madras on my campus through 2023.", icon: "redstone_ore" },
  { year: "2023", title: "First internship, first paper", detail: "Machine-learning intern at Suvidha Foundation, building sentiment models. Our skin-cancer detection paper was published.", icon: "iron_ore" },
  { year: "2023", title: "Designing for communities", detail: "Graphic design intern at Asiana Times, and designer of the T-shirts, logo and banners for GDG Durgapur's DevFest 2023.", icon: "amethyst_ore" },
  { year: "2024", title: "Graphics lead, Hack4Bengal 3.0", detail: "Led the graphics team for eastern India's biggest hackathon, took 4th at HackFest'24 and published three open-source packages.", place: "Kolkata", icon: "gold_ore" },
  { year: "2025", title: "Graduated, joined Accenture", detail: "Presented our street-light fault detection paper at IEEE INDISCON, finished my B.Tech in July and started as a Packaged Associate Software Developer in November.", place: "Kolkata", icon: "diamond_ore" },
  { year: "2026", title: "Certified and shipping", detail: "Earned Oracle, Google Cloud and Azure certifications in AI and cloud, and launched Cold Scout and Do-Whatever-You-Like.", icon: "emerald_ore" },
];

/* ───────── hobby: photography ─────────
   Photos from instagram.com/colddsam. To add more: put the image in /public/photos and list it here.
   w and h are the image's pixel size (or just its ratio) so the print keeps its shape.
   `settings` (lens, aperture, shutter, ISO) is optional; it shows along the viewfinder when set. */
export type Photo = { src: string; title: string; place: string; year: string; settings?: string; post?: string; w: number; h: number };
export const photos: Photo[] = [
  { src: "/photos/ig-1.webp", title: "The corner house", place: "Kolkata", year: "2025", post: "https://www.instagram.com/p/DKUrOQjytbs/", w: 1, h: 1 },
  { src: "/photos/ig-2.webp", title: "On guard", place: "Kolkata", year: "2025", post: "https://www.instagram.com/p/DG8R0R0SPv5/", w: 4, h: 5 },
  { src: "/photos/ig-3.webp", title: "Tram on the old line", place: "Kolkata", year: "2025", post: "https://www.instagram.com/p/DFxsi-Iyf6A/", w: 4, h: 5 },
  { src: "/photos/ig-5.webp", title: "Domes by the river", place: "Mallick Ghat, Kolkata", year: "2025", post: "https://www.instagram.com/p/DFAkeDITcQ3/", w: 1, h: 1 },
  { src: "/photos/ig-14.webp", title: "Winter rose", place: "Kolkata", year: "2023", post: "https://www.instagram.com/p/C06_40YvZlD/", w: 1, h: 1 },
  { src: "/photos/ig-7.webp", title: "Morning by the lake", place: "Kolkata", year: "2025", post: "https://www.instagram.com/p/DEui9DRTwEr/", w: 1, h: 1 },
  { src: "/photos/ig-6.webp", title: "Temple and cannas", place: "Kalighat, Kolkata", year: "2025", post: "https://www.instagram.com/p/DE42Jp_TTK9/", w: 1, h: 1 },
  { src: "/photos/ig-28.webp", title: "Crowd of cacti", place: "Botanical Garden, Kolkata", year: "2023", post: "https://www.instagram.com/p/Cqxq4rCP4MO/", w: 1, h: 1 },
  { src: "/photos/ig-10.webp", title: "Sun going down", place: "India", year: "2024", post: "https://www.instagram.com/p/C5i6bN4vuVH/", w: 1, h: 1 },
];
export const photoProfile = "https://www.instagram.com/colddsam/";

// The hotbar slots, one per section. Keys 1–9, 0 and - jump to them, like the number row.
export const sections = [
  { id: "spawn", label: "Spawn", icon: "grass" },
  { id: "about", label: "About", icon: "head" },
  { id: "skills", label: "Skills", icon: "pickaxe" },
  { id: "projects", label: "Projects", icon: "chest" },
  { id: "publications", label: "Writing", icon: "book" },
  { id: "achievements", label: "Achievements", icon: "trophy" },
  { id: "designs", label: "Design", icon: "frame" },
  { id: "videos", label: "Videos", icon: "disc" },
  { id: "hobby", label: "Hobby", icon: "camera" },
  { id: "journey", label: "Journey", icon: "rail" },
  { id: "contact", label: "Contact", icon: "letter" },
] as const;
export type SectionId = (typeof sections)[number]["id"];
