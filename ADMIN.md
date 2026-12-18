# Portfolio admin panel

Manage all the content of the portfolio (texts, projects, images, links, sections) from a web panel. No code editing needed.

## Start it

```bash
npm install      # first time only
npm start
```

- Site: http://localhost:8080/
- Admin: http://localhost:8080/admin

The first time you open `/admin` it asks you to create a password. The password is stored hashed in `.admin/credentials.json`. That folder is git-ignored and never published.

## What you can manage

| Page | What it controls |
| --- | --- |
| Site & SEO | Tab title, Google description, share image, logo, header button, menu links |
| Social links | GitHub / Instagram / LinkedIn… and where each one appears |
| Hero, About me, What I build, Projects, GitHub highlights, Collaborate, Contact, Footer | Every text, image, list and button of that section, plus a switch to hide the section |
| Projects (cards) | **Add project** form, Edit, Hide/Show, move up/down, Delete with Undo. Each action is saved on the site immediately (with a backup), so there's no Save button to press. Each project also has a **"See details" window**: gallery, video and a longer text (see below) |
| Message form | Texts, field labels and collaboration types of the request form on the site |
| Messages | Inbox of collaboration requests: read, star, archive, delete, reply by email. The sidebar shows how many are unread |
| Images | Upload (drag & drop), browse, copy path and delete pictures in `/images` |
| Backups | Every save keeps a copy (last 30). Restore any of them in one click |
| Publish | See what is not on the live site yet and publish by hand (saves are published automatically) |
| Account | Change password, log out |

**Live preview** shows your changes next to the form before you save.
**Save** (or Ctrl + S) writes `data/content.json` and rebuilds `index.html`.

**The live site follows by itself.** After every save (and every project, image or backup action) the admin commits the site files and pushes them to GitHub. Changes made within 3 seconds go into one commit. GitHub Pages then shows them about a minute later. The top bar tells you where it stands: *Publishing to the live site…*, *Live site up to date*, or *Live site not updated · Retry* if the push failed (no internet, for example). Start the server with `AUTO_PUBLISH=0` to turn this off and publish only from the **Publish** page.

In text fields marked as rich, `**word**` makes a word bold and Enter makes a new line.

### "See details": gallery, video and lightbox

Every project card (and the featured project) has a **See details** button. Clicking it, or the card's picture, opens a window with:

- a **carousel**: the card's screenshot first, then the gallery, with arrows, thumbnails, swipe and the ← → keys;
- a **lightbox**: click any image to see it full screen (← → to move, Esc or a click outside to close);
- the **video**, if the project has one, and the description plus the optional longer text.

Edit them in **Projects → Edit** under *"See details" window* (or, for El Moyaser, at the bottom of the *Featured project* fields):

| Field | What to put |
| --- | --- |
| More about the project | Longer text. Leave an empty line between paragraphs |
| Gallery | Images with a caption, in order. Upload or pick them like any image |
| Videos | Up to 6, each with a title (e.g. "Desktop app", "Mobile app"). A YouTube or Vimeo link, or **Upload video** (MP4/WebM up to 40 MB, saved in `videos/`). Several videos show side by side |

Keep uploaded videos short (under a minute, a few MB): they are stored in the GitHub repository. For longer videos, upload to YouTube and paste the link.

## How it works

```
data/content.json   all the content (edited by the admin)
admin/lib/render.js turns content.json into index.html
index.html          generated: don't edit it by hand, your changes would be overwritten
admin/              the admin server (Express) and panel (admin/ui)
css/, js/, images/  the site's design and pictures (unchanged)
videos/             project videos shown in the "See details" window
```

The public site stays a plain static page, so it can be hosted for free on GitHub Pages, Netlify or Vercel. Only you run the admin on your computer, and every save is pushed to GitHub automatically.

### Projects API (used by the admin, login required)

| Method | Path | Does |
| --- | --- | --- |
| GET | `/api/projects` | List the project cards |
| POST | `/api/projects` | Add one: `{ "project": { "title": "…", … }, "position": 0 }` |
| PUT | `/api/projects/:id` | Edit one (send only the fields that change) |
| DELETE | `/api/projects/:id` | Delete one (the response holds it, so it can be restored) |
| POST | `/api/projects/reorder` | New order: `{ "ids": ["…", "…"] }` |

The server validates everything: a title is required and must be unique, links must be `http(s)://`, and images must come from `images/`.

`npm run build` rebuilds `index.html` from `content.json` without starting the server.

## Collaboration messages

Visitors fill in the form on the site and the message is saved by the admin server in `.admin/messages.json`. That file is private: git-ignored and never published. Spam protection: a hidden bot trap, at most 5 messages per visitor every 15 minutes, and only your own site may post to the form.

**Important:** a message can only reach this inbox if visitors can reach the admin server. GitHub Pages can't run it, so the live site sends the form to **FormSubmit** instead, which emails each message to you. That address is in **Message form → Server address** (`https://formsubmit.co/ajax/…`). Leave that field empty only if the admin runs on a public server (see below) and serves the site itself.

## Going live with GitHub Pages

1. Create a GitHub repository (e.g. `soulafmaimounabelarbi-collab.github.io`).
2. `git remote add origin https://github.com/USER/REPO.git`
3. On GitHub: Settings → Pages → deploy from the `main` branch.
4. In the admin, open **Publish** and press **Publish now** once. After that, every save goes live by itself.

This site is live at https://soulafmaimounabelarbi-collab.github.io/ (repository `soulafmaimounabelarbi-collab/soulafmaimounabelarbi-collab.github.io`).

## Running the admin on a server (optional)

To edit from anywhere (phone, other computer), run it on a VPS behind HTTPS:

```bash
HOST=0.0.0.0 PORT=8080 ADMIN_PASSWORD='a-long-password' ADMIN_SECRET='random-string' TRUST_PROXY=1 npm start
```

Put nginx (or similar) with HTTPS in front of it. First-time password setup from the browser only works on localhost, so on a server use `ADMIN_PASSWORD`.
