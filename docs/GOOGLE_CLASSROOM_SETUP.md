# Google Classroom setup

CoursePilot reads Google Classroom with **read-only** access: your active courses, their announcements and your own coursework. It can't post, submit or change anything. To make the "Connect Google Classroom" button work, the person running CoursePilot creates a free Google Cloud "OAuth client" once. This takes about 10 minutes.

## 1. Create a Google Cloud project and turn on the Classroom API

1. Go to <https://console.cloud.google.com/> and sign in with a **personal** Google account. A school account may not be allowed to create projects.
2. At the top, open the project picker, choose **New project**, name it `CoursePilot` and press **Create**.
3. Open **APIs & Services → Library**, search for **Google Classroom API** and press **Enable**.

## 2. Set up the consent screen (Google Auth Platform)

Open **APIs & Services → OAuth consent screen**. Google calls this section *Google Auth Platform*.

1. **Branding:** app name `CoursePilot`, your email as the support and developer contact.
2. **Audience:** choose **External**.
   - While the app is in **Testing**, add your own Google account (and any friends who will use it) under **Test users**. Only those accounts can connect. **Google makes Testing connections expire after 7 days**, so you'd have to press Connect again every week.
   - To avoid the weekly reconnect, press **Publish app** to move it to **In production**. Google doesn't verify small personal apps, so it shows an "unverified app" warning screen (press *Advanced → Go to CoursePilot*), and it allows up to 100 users. That's fine for personal use. Verification is only needed before inviting many students.
3. **Data access:** add these scopes. Every one is read-only:
   - `.../auth/classroom.courses.readonly`
   - `.../auth/classroom.announcements.readonly`
   - `.../auth/classroom.coursework.me.readonly`
   - `openid` and `.../auth/userinfo.email` (to show which account is connected)

## 3. Create the OAuth client

1. Go to **Clients → Create client**. (In the older layout: **Credentials → Create credentials → OAuth client ID**.)
2. Application type: **Web application**, name `CoursePilot`.
3. **Authorized redirect URIs:** add `http://localhost:3000/api/google/callback`. When CoursePilot is deployed, also add `https://<your-domain>/api/google/callback`. The address must match `BETTER_AUTH_URL` exactly.
4. Press **Create**, then copy the **Client ID** and **Client secret**.

## 4. Put them in `.env`

```bash
GOOGLE_CLIENT_ID="1234567890-abc.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="GOCSPX-..."
```

Restart `npm run dev`. In CoursePilot, open **Settings → Connected sources → Google Classroom → Connect Google Classroom**. Never commit `.env`.

## If it doesn't work

| What you see | Why | What to do |
| --- | --- | --- |
| "Access blocked: CoursePilot has not completed the Google verification process" | The app is in Testing and this account isn't a test user | Add the account under **Audience → Test users**, or publish the app |
| "Error 400: redirect_uri_mismatch" | The redirect URI in Google Cloud differs from `BETTER_AUTH_URL` + `/api/google/callback` | Fix it in **Clients** (protocol, host and port must match) |
| "Access blocked: your institution's admin needs to review CoursePilot", or Settings says Google refused access to Classroom | Your **school** controls which outside apps may use school accounts, and Classroom data is often locked | Ask the school's IT office to allow the app, or use the Moodle calendar link and paste announcements instead. CoursePilot never tries to get around this. |
| Settings says to connect again | Access was removed at <https://myaccount.google.com/permissions>, or a Testing connection is over 7 days old | Press **Connect Google Classroom** again |

## What CoursePilot stores

- The Google account's email, so Settings can show which account is connected.
- A **refresh token**, encrypted (AES-256-GCM, see ADR-023). Short-lived access tokens are never stored.
- Your Classroom course names, and whether each is included and linked to a CoursePilot course.
- Announcements from the last 30 days and coursework that is upcoming (or from the last 30 days if it has no due date), copied into your Inbox as the original text.

Pressing **Disconnect** deletes the token and asks Google to revoke it. Items already in your Inbox stay, because they are yours. Everything is described in ADR-027.
