# Absensi BKR

Attendance app for Banten Kids Revival, used by the Arcadia and Modernland (MDL) branches. One codebase, two builds.

The app itself is in Indonesian, so menu names, buttons and command options below are kept as they appear. Both documents are in Indonesian too.

- [Work plan by phase](docs/RENCANA.md)
- [Business rules](docs/ATURAN-BISNIS.md)

## Running locally

```sh
npm install
npm run dev:mdl       # http://localhost:5173
npm run dev:arcadia   # http://localhost:5174
```

The dev server runs the real migration files on a small in-memory Postgres (PGlite) and fills it with made-up data. The "Masuk dengan Google" button opens an "Akun contoh" page in place of Google. It offers four accounts: a Kakak Pembina, a Super Admin, a new account for trying the welcome screens, and an account waiting for approval.

- Data changes are lost whenever the dev server restarts.
- The sample database clock starts on Sunday, 27 December 2026 at 09.20 and returns there every 90 minutes, so there is always an open attendance session.
- The database, accounts and sample data are never part of a build. A build without a database key only shows "Database belum disambungkan".

### Using Supabase in Docker

Login, permissions and functions behave the same as in production. Open Docker Desktop first, then run one of these:

```sh
npm run docker:mdl
npm run docker:arcadia
```

Each run empties and refills the local database, which holds one branch at a time. The dev server then starts at the same address as above, with the same "Akun contoh" page. Extra options:

- `npm run docker:mdl -- --besar` adds made-up data at the size of the real branch (about 1,400 kids for MDL).
- `npm run docker:mdl -- --isi-saja` fills the database without starting the dev server.
- `npm run docker:beban` simulates 20 phones taking attendance at once for 40 seconds, including responses lost on the way, then checks that no attendance or points went missing or were counted twice. Fill the database with `--besar` first.

Notifications can only be tried with `npm run dev:mdl`, because the sender does not run in this setup. Stop Supabase with `npx supabase stop`.

### Trying to close a period

A period cannot be closed while any attendance session is open, and the sample data always has one. Change the start time of today's Ibadah Anak Pagi to 07.00 first, then open Menu, Tutup Periode as a Super Admin.

### Trying the camera

Browsers only allow the camera on `localhost` or an https address.

- **Laptop:** open http://localhost:5173 and use the webcam. Real cards are read, but the result is "Kartu ini tidak terdaftar" because their IDs are not in the sample data.
- **Android:** connect the phone with a USB cable, open `chrome://inspect` on the laptop and forward port 5173 under Port forwarding. Then open http://localhost:5173 on the phone.
- **iPhone:** needs an https address, so it can only be tried once the app is hosted.

The dev server also has a "Coba tanpa kamera" button below the camera view.

## Connecting to Supabase

The production database address of each branch is in `src/config/branch.ts`. Copy `.env.example` to `.env.mdl.local` and `.env.arcadia.local`, then fill in the publishable key of that branch's project. `npm run build:mdl` and `npm run build:arcadia` use those keys. The build stops if it is given a secret key.

The dev server never connects to production, even when the keys are filled in.

### Changing the production database

Every migration in `supabase/migrations` is live in the MDL project since 31 December 2026. Arcadia only has the first ten, up to `20261224000300`. Never edit a migration that has been applied. Write every change as a new migration file and push it to both projects.

Log in once with the Supabase account that owns both projects. The `supabase/bkr.yaml` profile keeps that login apart from any other Supabase account on the same laptop. Logging in also makes the BKR account the CLI default. Delete `~/.supabase/profile` to go back to the previous account.

```sh
npx supabase login --profile supabase/bkr.yaml
npx supabase db push --profile supabase/bkr.yaml --remote=<project-ref> --dry-run # preview
npx supabase db push --profile supabase/bkr.yaml --remote=<project-ref>
```

`<project-ref>` is the first part of the Supabase address in `src/config/branch.ts`. Do not run `supabase config push` with `supabase/config.toml`. It holds laptop settings, and its login address is `localhost`.

### Setting the branch and the first Super Admin

Run one statement per database, matching its branch. Skip this if you are about to import the old data, because the import does it for you.

```sql
-- Last argument: Google email of the first Super Admin.
select private.setup_branch('mdl', null, 'superadmin@example.test');
select private.setup_branch('arcadia', '2026-27', 'superadmin@example.test'); -- 2026-27: the currently active period
```

The owner of that email becomes a Super Admin as soon as they sign in and fill in their profile. Later accounts are approved from the Akun dan Peran menu.

### Turning on Google login

1. In Google Cloud Console, fill in the OAuth consent screen (type External, then Publish) and create an OAuth client ID of type Web application.
2. Under Authorized redirect URIs, add `https://<project-ref>.supabase.co/auth/v1/callback`, one line per branch. For local Supabase, add `http://127.0.0.1:54321/auth/v1/callback`.
3. In the Supabase dashboard, open Authentication, Providers and enable Google with that client ID and secret. Email login is already off in both production projects.
4. Under Authentication, URL Configuration, set Site URL to the app address and Redirect URLs to `https://<domain>/**`.

Enter the client secret only in the Supabase dashboard, or in `supabase/.env` for local Supabase. Do not put it in `.env.mdl.local`, because that file ends up in the app.

### Turning on notifications (MDL)

Arcadia does not use this.

1. Run `npm run kunci-notifikasi`. Put `VITE_VAPID_PUBLIC_KEY` in `.env.mdl.local` and in the hosting build settings.
2. In the Supabase dashboard, open Edge Functions, Secrets and set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (`mailto:` followed by an administrator's email). The private key is stored nowhere else.
3. Deploy the sender:

   ```sh
   npx supabase functions deploy kirim-notifikasi --profile supabase/bkr.yaml --remote=<project-ref> --no-verify-jwt
   ```

   The database calls this function without a token. It takes no input and only sends what is due.
4. Run this in the SQL Editor. It installs `pg_net` and `pg_cron`, then checks for reminders every minute. It is safe to run again.

   ```sql
   select private.setup_push('https://<project-ref>.supabase.co/functions/v1/kirim-notifikasi');
   ```

5. Open Pengaturan in the app, turn notifications on and press Kirim Contoh.

Changing the keys means everyone has to turn notifications on again. The dev server makes its own temporary keys, so notifications can be tried on a laptop right away.

## Importing the old data

The source is a Firestore export laid out as `Arcadia/*.json` and `Modernland/*.json`. It contains children's personal data, so keep the folder outside this repo and delete it when you are done. The examples use `C:/data-collection`.

Card batches were never stored in Firestore. To bring them along, add `Modernland/batch-kartu.json` with one entry per finished batch, numbered from 1. `reason` (`hilang`, `rusak` or `salah_nama`) is optional and only for reprints:

```json
{ "batches": [{ "number": 1, "printedOn": "2026-05-10", "kids": [{ "id": "AAAA-0001" }, { "id": "BBBB-0002", "reason": "hilang" }] }] }
```

Kids recorded twice can be merged during the import. Add `Modernland/gabung-anak.json` (or `Arcadia/gabung-anak.json`) with one entry per child. Attendance from `remove` moves to `keep`, and `fill` replaces the fields you list. The import stops if a card was printed for the removed record but not for the kept one:

```json
{ "merges": [{ "keep": "AAAA-0001", "remove": ["BBBB-0002"], "fill": { "name": "Full Name", "school": "School" } }] }
```

Untidy spelling can be fixed the same way with `rapikan-anak.json`, which covers `name`, `parents`, `address` and `school`. It runs after the merge. `from` is the value that was reviewed, with extra spaces removed. If the export holds something else by then, the field is left alone and listed in the report. Use `null` to clear a field, such as an address that only says "-":

```json
{ "kids": { "AAAA-0001": { "name": { "from": "full name", "to": "Full Name" }, "address": { "from": "-", "to": null } } } }
```

The old app kept both parents in one field. The new one has separate fields for the father (`papi`), the mother (`mami`) and anyone else (`lainnya`), such as a guardian. `orang-tua.json` says who is who. It runs after the other two, so `from` is the value after merging and tidying. Parents that are not listed go to `lainnya`. The import stops if a name from `from` is missing in the split:

```json
{ "kids": { "AAAA-0001": { "from": "Mother Name / Father Name", "papi": "Father Name", "mami": "Mother Name" } } }
```

Kids nobody needs anymore can be left out with `hapus-anak.json`, which lists each ID with the name that was reviewed. It runs last. A child who has attended, has a printed card, has points or goes by another name in the export is kept and listed in the report instead:

```json
{ "kids": { "AAAA-0001": "Full Name" } }
```

Services that ended without a full attendance record go in `kehadiran-tidak-lengkap.json`, with the date, time and name that were reviewed. They are imported with the "Kehadiran Tidak Lengkap" mark, so reports leave them out of averages. A service that no longer matches is listed in the report and left unmarked:

```json
{ "services": { "REG-010126-0900": "2026-01-01 09:00 Service Name" } }
```

The old app had no list of helpers. Put them in `pembina.json` to bring them along. Only `name` is required. `nickname` is written without "Kak", and `teams` must match the team names in the roster format. For Modernland, `standing` (`pembina`, `asisten` or `aktivis`), `kom`, `baptized` and `cool` are optional too, with `"Belum"` in `kom` or `cool` for someone who has not joined. A helper who already exists keeps what is filled in and only gets the missing fields:

```json
{ "helpers": [{ "name": "Full Name", "nickname": "Nick", "birthDate": "1999-04-17", "teams": ["Pasukan 1"], "standing": "asisten", "kom": "KOM 100", "baptized": true, "cool": "Youth" }] }
```

Rehearse in a temporary database:

```sh
node supabase/import/run.ts --cabang mdl --data C:/data-collection
```

The report is written to the export folder as `laporan-pindah-mdl.xlsx`. The "berbeda" (different) column must be 0, except for MDL: 5 phone fields that held two numbers (PD-4) and 6 services whose time was corrected (PD-8).

For Supabase, write `DATABASE_URL` in `.env.pindah-mdl.local`, which Git ignores. A production address must use `sslmode=verify-full` and `sslrootcert` with the path of the certificate downloaded from the Supabase dashboard.

```sh
node --env-file=.env.pindah-mdl.local supabase/import/run.ts --cabang mdl --data C:/data-collection --database --superadmin <email>
```

This command rolls back everything at the end. Add `--simpan` to save for real. The comparison is shown first, and you have to type the branch name before anything is saved. A database that already contains kids or services is refused.

### Viewing real data in the dev server

Add `DATA_ASLI=C:/data-collection` to `.env.local` and restart the dev server. The kids, services, attendance and points come from the export. The export has no roster, and helpers only with `pembina.json`. Without that file both are made up. With it there are no made-up helpers and no December roster, only a few sample duties in January for the two local accounts, which use the helpers named in `localAccounts` (`{ "superadmin": "Full Name", "pembina": "Full Name" }`). The app opens on 27 December 2026: if the export has no services on that day, it gets made-up ones, otherwise the clock starts just after the last attendance. Nothing connects to Firebase or Supabase, and changes are lost when the server stops. Remove the line to go back to the sample data.

## Checks

```sh
npm run typecheck
npm test              # every test runs for Arcadia and MDL, database tests included
npm run test:postgres # the same tests on Supabase's own Postgres, needs Docker
npm run build:mdl     # output in dist/mdl
npm run build:arcadia # output in dist/arcadia
```

GitHub Actions runs the type check, the tests and both builds on every push to `main`.

To measure the speed of each read function, run `node scripts/measure-database.ts mdl 4` against an empty database set in `DATABASE_URL`. The 4 means four years of made-up data.

## Deploying to Vercel

Each branch is its own Vercel project, and both are connected to this repository. A push to `main` builds and publishes both. `vercel.json` holds the settings they share.

### Setting up a project

1. In Vercel, import this repository once per branch. Leave the build settings alone, because `vercel.json` already has them.
2. Fill in the environment variables for Production:

   | Name | Value |
   |---|---|
   | `CABANG` | `mdl` or `arcadia` |
   | `VITE_SUPABASE_KEY` | Publishable key of that branch |
   | `VITE_VAPID_PUBLIC_KEY` | MDL only, for notifications |

3. Under Settings, Deployment Checks, require the `periksa` check from GitHub. A new version then only reaches the site's own domain after the tests pass.
4. Add the site address to Redirect URLs in Supabase, as described under [Turning on Google login](#turning-on-google-login).

### Publishing a new version

Install new migrations in production before pushing. Vercel only publishes the site, and a new site on an old database fails.

If a new version misbehaves, use Instant Rollback in the Vercel dashboard. The free plan can only go back one version, and the database does not go back with it.

### Moving a domain

Add the domain under Settings, Domains, then copy the DNS records Vercel shows into the current DNS. The old app stops at that address as soon as the change spreads. Before moving a main domain, give every subdomain that points to it an address of its own, or it moves too. Leave the MX records alone.

## Folder layout

| Folder | Contents |
|---|---|
| `supabase/migrations` | Tables, business rules and access rules in the database |
| `supabase/tests` | Database tests, no Docker needed |
| `supabase/local` | Database, accounts and sample data for tests and the dev server |
| `supabase/import` | Import from the old app and its report |
| `supabase/functions` | Notification sender |
| `scripts` | Docker setup, load test, measurements and other tools |
| `src/auth` | Login, welcome screens and roles |
| `src/config` | Feature differences between the branches |
| `src/domain` | Business rules without UI. Tests use the rule numbers from ATURAN-BISNIS.md |
| `src/text` | All interface text |
| `src/screens` | Screens |
| `src/components` | Buttons, cards, forms, navigation and illustrations |
| `src/report` | Report contents, PDF, Excel, roster images and kids' cards |
| `src/assets` | Card background and font. The background is made with `node scripts/make-card.mjs <badge.png>`, and the badge is in the old app |
| `src/data` | All database calls and the data kept on the phone |
| `src/lib` | Sound, vibration, theme and push subscription on the phone |
| `src/tests` | Screen tests on the sample database |
