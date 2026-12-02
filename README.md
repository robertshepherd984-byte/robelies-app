# Robelie's Bakeshop – Recipe App

A phone-first app for Angelie's recipes: search, add, edit and delete recipes,
each with a photo, ingredients and directions. It installs on her home screen
with the Robelie's logo. Recipes are shared between her phone and yours.

**Files**

| File | What it is |
| --- | --- |
| `index.html` | The page and its look (brand colors and fonts) |
| `app.js` | How the app works |
| `config.js` | **Your settings: the only file you need to edit** |
| `manifest.webmanifest`, `sw.js`, `icons/` | What makes it installable like an app |
| `supabase-setup.sql` | Creates the database and photo storage |

---

## Step 1 – Try it first (optional, 2 minutes)

With `config.js` left empty, the app runs in **demo mode**: everything saves on
that one phone only. Put it on GitHub Pages (step 3) and open it on your phone
to see how it feels before setting up Supabase.

## Step 2 – Supabase (the shared database, free)

1. Go to **supabase.com** → sign in → **New project**. Name it `robelies`,
   choose a strong database password, and pick the **Singapore** region
   (closest to Cebu).
2. Open **SQL Editor** → **New query**, paste everything from
   `supabase-setup.sql`, then press **Run**.
3. Create the login: **Authentication → Users → Add user → Create new user**.
   - Email: any address you control, e.g. `robeliesbakeshop@yourmail.com`
   - Password: **her 6-digit PIN**, e.g. `428615` (not a birthday)
   - Tick **Auto Confirm User**
4. **Turn off new sign-ups:** Authentication → Sign In / Providers →
   switch off **Allow new users to sign up**. This keeps strangers out.
5. Copy your keys from **Project Settings → API** (or **API Keys**):
   the **Project URL** and the **anon / publishable** key.
6. Put them in `config.js`:

```js
window.ROBELIES_CONFIG = {
  SUPABASE_URL: "https://abcdxyz.supabase.co",
  SUPABASE_ANON_KEY: "eyJ... or sb_publishable_...",
  LOGIN_EMAIL: "robeliesbakeshop@yourmail.com",
  FACEBOOK_URL: ""
};
```

The anon/publishable key is meant to be public. The security comes from the
login plus the rules in `supabase-setup.sql`. **Never** put the
`service_role` / secret key in this file.

## Step 3 – GitHub Pages (hosting, free)

1. On github.com, create a new repository, e.g. `robelies-app` (Public).
2. **Add file → Upload files**, then drag in everything from this folder,
   including the `icons` folder. Commit.
3. **Settings → Pages** → Source: **Deploy from a branch**, Branch: `main`,
   folder `/ (root)` → Save.
4. After about a minute, the app is live at
   `https://YOUR-USERNAME.github.io/robelies-app/`

To change something later, upload the new file over the old one. Her app
picks up the change the next time she opens it.

## Step 4 – Put it on her phone

Send her the link on Messenger. She opens it in her browser and:

- **Android (Chrome):** taps the **Install** button in the app's green
  banner, or the ⋮ menu → **Install app / Add to Home screen**.
- **iPhone (Safari):** taps **Share** → **Add to Home Screen**.

The Robelie's icon then appears on her home screen. She enters her PIN once
and stays logged in. You use the same link and PIN on your phone.

---

## Good to know

- **Photos** are shrunk on the phone before uploading, so they load fast and
  use little mobile data. The free Supabase plan holds thousands of them.
- **Typing tips for her:** one ingredient per line and one step per line.
  The app adds the bullets and step numbers by itself.
- **Forgot the PIN?** In Supabase → Authentication → Users, open the user and
  set a new password.
- **Lock app** (at the bottom of the recipe list) logs out on that phone.
- **Supabase free projects pause after about a week with no use.** If the app
  stops loading after a long break, open the Supabase dashboard and click
  **Restore project**. Regular use keeps it awake.

## Coming next

Money tracker with receipt photos, recipe pricing (ingredients, LPG,
her time, packaging), a Learn tab, savings goals and orders.
