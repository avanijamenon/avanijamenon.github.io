# Putting the bookshelf online

This folder is the **Books** tab of the main site: https://avanijamenon.github.io/books/
It's hosted free by GitHub Pages along with the rest of the site. **Supabase** (a free database) lets you add books from the page itself.

## 1. Create the Supabase project (~5 min)

1. Go to https://supabase.com → **Start your project** → sign up (GitHub login works).
2. **New project** → any name (e.g. `bookshelf`), set a database password (save it somewhere), pick the region closest to you. Free plan.
3. When it's ready, open **SQL Editor** → **New query**.
4. Paste everything from [`supabase/setup.sql`](supabase/setup.sql).
   **Replace `YOUR_EMAIL_HERE` (4 places) with the email you'll sign in with**, then click **Run**.
5. **Authentication → Users → Add user → Create new user** → enter that same email (any password, tick "Auto confirm"). This is your owner account.
6. **Authentication → Sign In / Providers** → turn **off** "Allow new users to sign up". (Only you need an account.)
7. **Authentication → URL Configuration**:
   - **Site URL**: `https://avanijamenon.github.io/books/`
   - **Redirect URLs**: add that same address, plus `http://127.0.0.1:8766/books/` for testing on your computer.
8. **Project Settings → API** → copy the **Project URL** and the **anon public** key into [`config.js`](config.js).
   (The anon key is meant to be public. Never use the `service_role` key.)

## 2. Use it

- Visitors see a read-only shelf.
- Click **sign in** (bottom of the page) → enter your email → click the link in your inbox. Now you can:
  - **+ add a book** – search, pick shelf + genre, done. It's live for everyone immediately.
  - Click any book to rate it, update progress, write a note, move it between shelves, or remove it.
- First time signed in with an empty shelf, you'll get a button to import the sample books. Skip it if you'd rather start fresh.
- **export backup** in the footer downloads a copy of your library anytime.

## 3. Publish

Commit and push the site repo as usual. GitHub Pages updates within a minute or two.
After that, adding books needs no code changes: just sign in on the page.

To preview locally: `python3 -m http.server 8766` in the site folder, then open http://127.0.0.1:8766/books/

## Notes

- Supabase free projects **pause after ~1 week with no activity**. If someone visits a paused project, the shelves won't load. Click **Restore** in the Supabase dashboard to wake it. Any regular visits or edits keep it awake.
- Without `config.js` filled in, the site runs in **local mode**: books are saved only in that browser.
