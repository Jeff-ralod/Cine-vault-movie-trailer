# CineVault

CineVault is a movie and series discovery site. It has live movie feeds, movie and TV search, dedicated title pages with cast and episode trailers, a browser-saved watchlist, optional email/password accounts, and an opt-in weekly release digest.

## Start it

1. Install [Node.js 18 or newer](https://nodejs.org/).
2. Open this folder in a terminal.
3. Run `npm start` (or `node server.js`).
4. Visit <http://localhost:3000>.

### Open from VS Code

Use **Run and Debug** and select **CineVault: Start and open in browser**, then press **F5**. This starts the Node server and opens the working site at <http://localhost:3000>. Stop any existing CineVault server in its terminal first if port 3000 is already in use. The **Go Live** button from the Live Server extension only serves static files; it does not run CineVault's `/api` routes, so movie and series sections will not load correctly from that preview.

Movie feeds and search require `TMDB_API_KEY`. Copy `.env.example` to `.env`, add the key, then restart CineVault. Netlify deployments need the same value in site environment variables.

## Optional accounts and email updates

Accounts use Supabase Auth. Create a Supabase project, set its Site URL and allowed redirect URL to your CineVault site, and put its project URL, publishable key (or legacy anon key), and secret key (or legacy service-role key) in `.env` (or Netlify environment variables). Set the Site URL to the local origin for local testing. Enable Supabase email confirmation and configure SMTP so verification messages reach users. Set `ADMIN_EMAIL` to the owner's email; only a confirmed account matching that server-side value receives the admin role. The owner dashboard reports account and digest opt-in totals. Roles cannot be granted from the sign-up form.

Weekly movie updates use Resend. Verify a sender domain with Resend, then configure `RESEND_API_KEY` and `RESEND_FROM_EMAIL`. Generate a private unsubscribe secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and set it as `DIGEST_UNSUBSCRIBE_SECRET`. Set `SITE_URL` to the public CineVault origin. Weekly emails are unchecked by default; only confirmed users who opt in receive the digest. The Netlify scheduled function sends the digest every Monday at 08:00 UTC after deployment. Set all of these secrets in the Netlify site environment as well as local `.env` if you use both.

The site previews official trailers and links to JustWatch to check licensed streaming availability; it does not host full-length films or episodes. Offline downloads must use the licensed streaming service's own app and depend on its plan and availability.

The site previews official trailers and links to JustWatch to check licensed streaming availability; it does not host full-length films or episodes. Offline downloads must use the licensed streaming service's own app and depend on its plan and availability.
