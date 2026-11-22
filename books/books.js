// Your starting library. Edit freely — these are sample books to replace with your own.
//
// shelf:  "read" | "reading" | "tbr"   (tbr = want to read)
// genre:  any label you like — filters are built from whatever you use here
// Optional: rating (1–5), progress (0–100, for "reading"), note, isbn (most reliable
// cover match), cover (a direct image URL to override the cover), color (spine color).
//
// Covers are looked up automatically on Open Library by title + author.
// Note: once you add/move/remove books in the browser, your library is saved in
// localStorage and this file is only used again after "Reset" (footer).

window.DEFAULT_BOOKS = [
  // ── Read ──────────────────────────────────────────────
  { title: "The Midnight Library", author: "Matt Haig", genre: "Fiction", shelf: "read", rating: 4 },
  { title: "Normal People", author: "Sally Rooney", genre: "Fiction", shelf: "read", rating: 4 },
  { title: "The Seven Husbands of Evelyn Hugo", author: "Taylor Jenkins Reid", genre: "Fiction", shelf: "read", rating: 5 },
  { title: "The Hobbit", author: "J.R.R. Tolkien", genre: "Fantasy", shelf: "read", rating: 5 },
  { title: "Circe", author: "Madeline Miller", genre: "Fantasy", shelf: "read", rating: 5 },
  { title: "Dune", author: "Frank Herbert", genre: "Sci-Fi", shelf: "read", rating: 4 },
  { title: "Project Hail Mary", author: "Andy Weir", genre: "Sci-Fi", shelf: "read", rating: 5 },
  { title: "Educated", author: "Tara Westover", genre: "Memoir", shelf: "read", rating: 5 },
  { title: "Sapiens", author: "Yuval Noah Harari", genre: "History", shelf: "read", rating: 4 },
  { title: "Thinking, Fast and Slow", author: "Daniel Kahneman", genre: "Psychology", shelf: "read", rating: 4 },
  { title: "Atomic Habits", author: "James Clear", genre: "Self-help", shelf: "read", rating: 3 },

  // ── Currently reading ─────────────────────────────────
  { title: "Tomorrow, and Tomorrow, and Tomorrow", author: "Gabrielle Zevin", genre: "Fiction", shelf: "reading", progress: 62 },
  { title: "Fourth Wing", author: "Rebecca Yarros", genre: "Fantasy", shelf: "reading", progress: 25 },
  { title: "The Creative Act", author: "Rick Rubin", genre: "Design", shelf: "reading", progress: 40 },

  // ── Want to read ──────────────────────────────────────
  { title: "The Overstory", author: "Richard Powers", genre: "Fiction", shelf: "tbr" },
  { title: "Babel", author: "R.F. Kuang", genre: "Fantasy", shelf: "tbr" },
  { title: "Piranesi", author: "Susanna Clarke", genre: "Fantasy", shelf: "tbr" },
  { title: "Klara and the Sun", author: "Kazuo Ishiguro", genre: "Sci-Fi", shelf: "tbr" },
  { title: "Crying in H Mart", author: "Michelle Zauner", genre: "Memoir", shelf: "tbr" },
  { title: "The Design of Everyday Things", author: "Don Norman", genre: "Design", shelf: "tbr" },
  { title: "Range", author: "David Epstein", genre: "Psychology", shelf: "tbr" },
];
