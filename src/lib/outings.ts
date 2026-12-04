/** City outings: attendees offer to visit a place in the host city together, others join. Shared by client and server. */

export type Pace = "relaxed" | "steady" | "brisk";
export const PACE: Record<Pace, string> = { relaxed: "Relaxed, plenty of stops", steady: "Steady", brisk: "Brisk, lots of walking" };
export type Access = "step-free" | "partly" | "not-step-free";
export const ACCESS: Record<Access, string> = { "step-free": "Step-free", partly: "Partly step-free (some slopes or steps)", "not-step-free": "Steps or steep ground" };

export type Place = { id: string; name: string; area: string; kind: "Historic" | "Architecture" | "Museum" | "Park & views" | "Market & streets" | "Day trip"; minutes: number; access: Access; blurb: string };

/** What the app sends to attendees (no device keys; contact details only to members of the group). */
export type OutingPublic = {
  id: string;
  placeId: string | null;
  place: string;
  day: string; // YYYY-MM-DD
  time: string; // HH:MM, local to the city
  meet: string;
  note: string;
  max: number;
  pace: Pace;
  access: Access;
  host: string;
  people: string[]; // names of everyone going, host first
  mine: "host" | "joined" | null;
  contacts: { name: string; contact: string }[]; // only filled when `mine` is set
  createdAt: number;
};

/** Curated places per host city (historic and cultural highlights). Matched on the programme's location. */
const CITIES: { match: RegExp; city: string; places: Place[] }[] = [
  {
    match: /barcelona/i,
    city: "Barcelona",
    places: [
      { id: "sagrada", name: "Sagrada Família", area: "Eixample", kind: "Architecture", minutes: 90, access: "step-free", blurb: "Gaudí’s basilica, under construction since 1882 and a UNESCO World Heritage site." },
      { id: "gothic", name: "Gothic Quarter and Cathedral", area: "Ciutat Vella", kind: "Historic", minutes: 120, access: "partly", blurb: "Medieval lanes, Roman walls and Barcelona Cathedral in the old city." },
      { id: "smdm", name: "Santa Maria del Mar", area: "El Born", kind: "Historic", minutes: 40, access: "step-free", blurb: "A 14th-century Catalan Gothic basilica built by the people of the waterfront." },
      { id: "picasso", name: "Museu Picasso", area: "El Born", kind: "Museum", minutes: 90, access: "step-free", blurb: "Picasso’s early work, in five medieval palaces." },
      { id: "guell", name: "Park Güell", area: "Gràcia", kind: "Park & views", minutes: 90, access: "partly", blurb: "Gaudí’s hillside park with mosaics and wide views over the city." },
      { id: "batllo", name: "Casa Batlló", area: "Passeig de Gràcia", kind: "Architecture", minutes: 60, access: "step-free", blurb: "Gaudí’s ‘house of bones’, a landmark of Catalan modernisme." },
      { id: "pedrera", name: "Casa Milà (La Pedrera)", area: "Passeig de Gràcia", kind: "Architecture", minutes: 60, access: "partly", blurb: "Gaudí’s stone apartment building with its sculpted rooftop." },
      { id: "palau", name: "Palau de la Música Catalana", area: "Sant Pere", kind: "Architecture", minutes: 60, access: "partly", blurb: "A modernista concert hall with a stained-glass skylight; guided tours." },
      { id: "santpau", name: "Sant Pau Recinte Modernista", area: "Guinardó", kind: "Architecture", minutes: 75, access: "step-free", blurb: "A former hospital complex by Domènech i Montaner, now open to visit." },
      { id: "montjuic", name: "Montjuïc Castle and hill", area: "Sants-Montjuïc", kind: "Park & views", minutes: 120, access: "partly", blurb: "A 17th-century fortress above the port, reached by cable car." },
      { id: "boqueria", name: "La Boqueria and La Rambla", area: "Ciutat Vella", kind: "Market & streets", minutes: 60, access: "step-free", blurb: "The city’s best-known food market on its most famous street." },
      { id: "barceloneta", name: "Barceloneta seafront", area: "Barceloneta", kind: "Park & views", minutes: 90, access: "step-free", blurb: "The old fishermen’s quarter and a long promenade by the sea." },
    ],
  },
  {
    match: /pittsburgh/i,
    city: "Pittsburgh",
    places: [
      { id: "cathedral", name: "Cathedral of Learning", area: "Oakland", kind: "Historic", minutes: 60, access: "step-free", blurb: "A 42-storey Gothic Revival tower with the Nationality Rooms classrooms." },
      { id: "carnegie", name: "Carnegie Museums of Art and Natural History", area: "Oakland", kind: "Museum", minutes: 120, access: "step-free", blurb: "Art, dinosaurs and gems under one roof." },
      { id: "phipps", name: "Phipps Conservatory", area: "Schenley Park", kind: "Park & views", minutes: 90, access: "step-free", blurb: "A Victorian glasshouse from 1893 with seasonal flower shows." },
      { id: "incline", name: "Duquesne Incline and Mount Washington", area: "Mount Washington", kind: "Historic", minutes: 60, access: "partly", blurb: "An 1877 funicular up to the city’s best skyline view." },
      { id: "point", name: "Point State Park and Fort Pitt Museum", area: "Downtown", kind: "Historic", minutes: 60, access: "step-free", blurb: "Where three rivers meet, on the site of an 18th-century fort." },
      { id: "warhol", name: "The Andy Warhol Museum", area: "North Shore", kind: "Museum", minutes: 90, access: "step-free", blurb: "The largest museum dedicated to a single artist in North America." },
      { id: "heinz", name: "Heinz History Center", area: "Strip District", kind: "Museum", minutes: 120, access: "step-free", blurb: "Western Pennsylvania history in a restored ice warehouse." },
      { id: "strip", name: "Strip District", area: "Strip District", kind: "Market & streets", minutes: 90, access: "step-free", blurb: "Historic market streets with food stalls and local shops." },
      { id: "mattress", name: "Mattress Factory", area: "Mexican War Streets", kind: "Museum", minutes: 90, access: "partly", blurb: "Room-sized installation art in a historic neighborhood." },
      { id: "fallingwater", name: "Fallingwater (day trip)", area: "Mill Run, about 1.5 h away", kind: "Day trip", minutes: 240, access: "not-step-free", blurb: "Frank Lloyd Wright’s house over a waterfall; book tours ahead." },
    ],
  },
];

/** The host city and its places, from the programme's location (other cities: attendees suggest places themselves). */
export function cityOf(location: string) {
  const c = CITIES.find((x) => x.match.test(location));
  return c ? { city: c.city, places: c.places } : { city: location.split(",").pop()?.trim() || "the host city", places: [] as Place[] };
}
