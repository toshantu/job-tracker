# Job Tracker

A web app for keeping track of job applications, interview stages and the CV and cover letter used for each, with a CV check that compares your CV with a job description.

**Live:** https://job-tracker-tosh9.vercel.app

The backend runs on a free plan and sleeps when idle, so the first request can take about a minute.

## Features

- Sign in with Google or GitHub. There are no passwords to create.
- Applications grouped by status, with search, interview stages and document notes.
- CV check: an AI model picks out keywords from a job description and shows which ones your CV covers.
- Light and dark, following your device.

## How it fits together

| Part | Built with | Hosted on |
| --- | --- | --- |
| Frontend (`frontend/`) | Next.js 16, TypeScript, Tailwind | Vercel |
| API (`backend/`) | ASP.NET Core, .NET 10 | Render (Docker) |
| Database | PostgreSQL, Entity Framework Core | Neon |
| CV check | Groq | |

The browser only talks to the frontend's own address. Requests to `/api/*` are passed on to the API, so the session cookie stays first-party.

## Sign-in and security

The OAuth 2.0 Authorization Code flow with PKCE is written by hand, as a way to learn what a library normally hides.

- `state` ties the callback to the browser that started the sign-in.
- PKCE means an intercepted code is useless without the verifier.
- For Google, the ID token's signature, issuer, audience, expiry and `nonce` are checked.
- The session is an `HttpOnly`, `Secure`, `SameSite=Lax` cookie, so page scripts cannot read it.
- Accounts are keyed on the provider's user id, never on email address.
- Every query for applications, stages and documents is filtered by the signed-in user.
- The frontend sends a Content Security Policy and other security headers.

## Run it locally

You need .NET 10, Node.js 24, a PostgreSQL database, OAuth apps at Google and GitHub, and a Groq API key.

1. Register these redirect addresses with the two providers:
   - `http://localhost:3000/api/auth/google/callback`
   - `http://localhost:3000/api/auth/github/callback`
2. Store the secrets outside the repository:

   ```powershell
   cd backend
   dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=...;Database=...;Username=...;Password=...;SSL Mode=Require"
   dotnet user-secrets set "Authentication:Google:ClientId" "..."
   dotnet user-secrets set "Authentication:Google:ClientSecret" "..."
   dotnet user-secrets set "Authentication:GitHub:ClientId" "..."
   dotnet user-secrets set "Authentication:GitHub:ClientSecret" "..."
   dotnet user-secrets set "Ai:Groq:ApiKey" "..."
   ```
3. Create the tables (needs the `dotnet-ef` tool), then start the API:

   ```powershell
   dotnet ef database update
   dotnet run
   ```
4. In a second terminal, create `frontend/.env.local` containing `BACKEND_ORIGIN=http://localhost:5073`, then:

   ```powershell
   cd frontend
   npm ci
   npm run dev
   ```

## Tests

```powershell
dotnet test tests/JobTracker.Api.Tests/JobTracker.Api.Tests.csproj
cd frontend; npm run lint; npm test; npm run build; npx tsc --noEmit
```

The backend tests need no secrets, database or network.

## Deployment

Both hosts deploy from `main`. Pull requests run CI first, and a smoke test runs after a merge. Database migrations are not applied automatically.

A daily workflow checks that the API is up. GitHub turns off scheduled workflows in a public repository after 60 days without activity; re-enable it from the Actions tab.

## Known limitations

- No way to delete your account in the app yet (see [PRIVACY.md](PRIVACY.md)).
- Signing in with Google and with GitHub gives two separate accounts.
- Signing out does not revoke a copy of the session cookie, which expires after 14 days without use.
- No automated test yet proves that one user cannot reach another's data.

## Privacy

See [PRIVACY.md](PRIVACY.md).
