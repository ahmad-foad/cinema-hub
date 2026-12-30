# Turn on sync across devices (about 10 minutes, once)

Until you do this, the site works exactly as before: accounts live in each browser.

## 1. Create a free Supabase project
1. Go to https://supabase.com and click **Start your project**, then sign up. Signing in with GitHub is easiest.
2. Click **New project**.
   - Name: `movie-night`
   - Database password: click **Generate a password** and keep it somewhere safe. You won't need it for the site.
   - Region: the one closest to you.
3. Click **Create new project** and wait about a minute while it sets up.

## 2. Create the table
1. In the left menu, open **SQL Editor**, then click **New query**.
2. Open the file `supabase/setup.sql` from this folder, copy all of it, and paste it in.
3. Click **Run**. It should say "Success. No rows returned".

## 3. Turn off email confirmation
Accounts use usernames, not real emails, so confirmation emails can't work.
1. In the left menu, open **Authentication**, then **Sign In / Providers**.
2. Under **Email**, switch **Confirm email** OFF, then click **Save**.

## 4. Copy the two values into the site
1. Open **Project Settings**, then **API Keys** (or click **Connect** at the top).
2. Open `js/sync-config.js` in this folder and fill in:
   - `SUPABASE_URL`: the **Project URL**, like `https://abcdefghij.supabase.co`
   - `SUPABASE_KEY`: the **anon** or **publishable** key.
     It is made to be public, and the security rules from step 2 protect the data.
3. Save the file.

Never use the **service_role** or **secret** key. The site refuses it anyway.

## 5. Tell Claude "done"
Don't paste the values into the chat. Claude reads them from the file, tests real syncing between two
"devices", and then pushes the site.

## Upgrade 2: watch parties, lists and account recovery

These need one more paste, once. Until you do it the website simply keeps those parts hidden.

1. Open your project on supabase.com and click **SQL Editor** in the left bar, then **New query**.
2. Open `supabase/upgrade-2.sql`, copy all of it, and paste it into the empty box.
3. Click **Run**. If Supabase warns that the query changes things, that is expected: confirm it.
4. You should see `Movie Night upgrade 2 is installed.` Watch parties, lists and recovery codes switch on by themselves the next time a page loads.

It is safe to run twice, and it does not touch anyone's saved films. If it stops with an error, nothing was changed: copy the error text and ask for help with it.
