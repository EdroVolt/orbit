# Request for Microsoft 365 administrator review

I’d like to use Orbit Personal, a single-user desktop app, for read-only Outlook and Teams triage. The Microsoft Entra App registrations page returns HTTP 401 for my work account. Could you confirm whether local storage of these records is permitted and, if approved, register the app for me?

- Use a single-tenant public desktop client with authorization code and PKCE. The loopback redirect URI is `http://127.0.0.1:4321/oauth/microsoft`. Microsoft documents the HTTP loopback IP option under [redirect URI restrictions](https://learn.microsoft.com/en-us/entra/identity-platform/reply-url).
- Request delegated Microsoft Graph permissions only. Mail.ReadBasic reads Outlook headers. Chat.Read allows reading the signed-in user's chats, though Orbit only polls selected chat IDs. offline_access enables refresh while the app is running. No application permissions or client secret are needed.
- Restrict sign-in to my account if supported. I only need the application client ID and tenant ID, with no elevated directory role.

Orbit stores subject lines, sender details, timestamps, short chat excerpts and links in local SQLite. The OS credential store holds the refresh token. The app is available from the PC and via owner-restricted Tailscale HTTPS. Coding assistants cannot list inbox messages through the Orbit MCP integration. Linked tasks follow their own access rules. Only content you put into a shared task is visible through MCP. The message and link remain private. No automatic replies, forwarding or source modifications are enabled.

---

_Maintainer note: after approval, configure the returned IDs locally using [PROVIDERS.md](PROVIDERS.md)._
