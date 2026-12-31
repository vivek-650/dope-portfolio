/** The road: one milestone stone per stop, told in the first person. */
export type Stop = {
  cap: string; // on the yellow cap
  place: string;
  hindi?: string;
  title: string;
  body: string;
  prop?: "hills" | "books" | "stars" | "blocks" | "doors";
};

export const ROAD: Stop[] = [
  {
    cap: "0 km",
    place: "Dumka",
    hindi: "दुमका",
    title: "It starts in Dumka.",
    body: "A small town in Jharkhand with low green hills all around it. Home.",
    prop: "hills",
  },
  {
    cap: "2020",
    place: "Durgapur",
    hindi: "दुर्गापुर",
    title: "Then Durgapur, for school.",
    body: "Two years at Delhi Public School, finishing my senior secondary.",
  },
  {
    cap: "2022",
    place: "Asansol",
    hindi: "आसनसोल",
    title: "Four years in Asansol, learning how computers think.",
    body: "Computer science at Asansol Engineering College. I learned the theory in class and the craft by shipping things nobody had asked for.",
    prop: "books",
  },
  {
    cap: "2024",
    place: "Escenems",
    title: "My first job was reading the stars.",
    body: "At Escenems I built Vedic Rashi, an astrology app you can chat with. Conversations, reports, payments: I made it end to end and put it in people's hands.",
    prop: "stars",
  },
  {
    cap: "2025",
    place: "Asan",
    title: "Then I made the pieces other people build with.",
    body: "At Asan Innovators I worked on Asandev Nest: buttons, forms and screens designed once, so the whole team could move faster and still look like one product.",
    prop: "blocks",
  },
  {
    cap: "2026",
    place: "Waegoo",
    title: "One hotel, three doors.",
    body: "Waegoo runs hotel bookings. The admin, the client and the partner each needed their own way in, so I built all three from scratch. Together they took 60% of the manual work off the team.",
    prop: "doors",
  },
];

export type Shelf = { title: string; line: string; story: string; wide?: boolean; focus?: string };

/** How each project is told on the shelf. Links and images come from resume.tsx. */
export const SHELF: Shelf[] = [
  { title: "Samvad AI", wide: true, line: "Sits in your meetings so you can listen.", story: "Samvad means conversation. It joins your Zoom, Meet or Teams call, takes the notes, and turns “we should do this” into a task in the tool your team already uses. It was my first product." },
  { title: "CheatMaker", line: "A whole syllabus on one page.", story: "For the night before the exam. Paste the syllabus and it finds what matters, then lays it out as a cheat sheet you can print. More than 10,000 people use it in a month." },
  { title: "Playlix", line: "Turns a YouTube playlist into a course.", story: "Everyone has a “learn this someday” playlist. Playlix gives it chapters, remembers where you stopped, and tells you what to watch next." },
  { title: "Versera Media", wide: true, line: "A loud website for a creator agency.", story: "Versera Media pairs brands with regional creators. The site had to be as loud as the people on it, so I went big on type and motion." },
  { title: "Seolytics", wide: true, line: "Tells you why Google ignores you.", story: "Give it a web address and it comes back with a plain list of what to fix." },
  { title: "Sanjay Puja Bhandar", line: "A neighbourhood puja shop, now online.", story: "A store in Asansol that sells agarbatti, idols and everything a ritual needs. I built the shop, the checkout and the order desk behind it." },
  { title: "Askly AI", line: "Ask a PDF a question. It answers.", story: "Drop in a document, a website or a video, then ask it things like you would ask a friend who had actually read it." },
  { title: "Skill Nest", line: "One of my first big builds: a place to learn.", story: "Courses, students, teachers, payments. It taught me how much there is behind a simple “Enrol” button." },
];
