/** The road: one milestone per stop, told in the first person. About the person, not the job titles. */
export type Stop = {
  id: number; // which painted stone, see tools/props
  place: string;
  title: string;
  body: string;
  prop?: "books" | "diya" | "controls" | "doors";
};

export const ROAD: Stop[] = [
  {
    id: 0,
    place: "Dumka",
    title: "It started with YouTube and a lot of tinkering.",
    body: "No grand plan. I'd watch how something was made, take it apart, break it, and stay up until it worked again. I still do that.",
  },
  {
    id: 2,
    place: "Asansol",
    title: "Then I fell for systems.",
    body: "The screen is the small part. I got hooked on what sits behind it: how the pieces fit, what happens when one fails, and why the good ones stay quiet.",
    prop: "books",
  },
  {
    id: 3,
    place: "Escenems",
    title: "I like being the one who decides.",
    body: "My first job was an astrology app you could chat with, and it was mine end to end. What goes in, what stays out, when it's ready. Turns out I enjoy making that call.",
    prop: "diya",
  },
  {
    id: 4,
    place: "Asan",
    title: "Build it once. Build it right.",
    body: "Here I made the pieces other people build with. One set of buttons, forms and screens, so nobody starts from zero and everything looks like it belongs together.",
    prop: "controls",
  },
  {
    id: 5,
    place: "Waegoo",
    title: "If I build it, I own it.",
    body: "One hotel booking system, three doors: admins, clients and partners. I built all three from scratch, so nobody has to ask whose job it is when something breaks.",
    prop: "doors",
  },
  {
    id: 6,
    place: "Lumos Logic",
    title: "Same habit, bigger machines.",
    body: "Today I'm at Lumos Logic, working on an AI that picks up the phone and talks. Take it apart, understand it, make it better.",
  },
];

export type Shelf = { title: string; line: string; story: string; wide?: boolean };

/** How each project is told on the shelf. Links and images come from resume.tsx. */
export const SHELF: Shelf[] = [
  { title: "CheatMaker", wide: true, line: "A whole syllabus on one page. Used by 10,000+ people in a month.", story: "For the night before the exam. Paste the syllabus and it finds what matters, then lays it out as a cheat sheet you can print. More than 10,000 people use it in a month." },
  { title: "Samvad AI", line: "Sits in your meetings so you can listen.", story: "Samvad means conversation. It joins your Zoom, Meet or Teams call, takes the notes, and turns “we should do this” into a task in the tool your team already uses. It was my first product." },
  { title: "Playlix", line: "Turns a YouTube playlist into a course.", story: "Everyone has a “learn this someday” playlist. Playlix gives it chapters, remembers where you stopped, and tells you what to watch next." },
  { title: "Versera Media", wide: true, line: "A loud website for a creator agency.", story: "Versera Media pairs brands with regional creators. The site had to be as loud as the people on it, so I went big on type and motion." },
  { title: "Seolytics", wide: true, line: "Tells you why Google ignores you.", story: "Give it a web address and it comes back with a plain list of what to fix." },
  { title: "Sanjay Puja Bhandar", line: "A neighbourhood puja shop, now online.", story: "A store in Asansol that sells agarbatti, idols and everything a ritual needs. I built the shop, the checkout and the order desk behind it." },
  { title: "Askly AI", line: "Ask a PDF a question. It answers.", story: "Drop in a document, a website or a video, then ask it things like you would ask a friend who had actually read it." },
  { title: "Skill Nest", line: "One of my first big builds: a place to learn.", story: "Courses, students, teachers, payments. It taught me how much there is behind a simple “Enrol” button." },
];
