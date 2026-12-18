# Read-only connections

## Orbit desktop sign-in

On the PC open [Connections](http://127.0.0.1:4321/#connections). The Google desktop client in data/google-client.json requests Gmail metadata only. Choose Connect Gmail and approve the test app from the listed test account. Google can require fresh authorization for apps in testing. The server exchanges a single-use code using PKCE and stores the refresh token in the current user's OS credential manager, keyed by the full data directory path. Sign in again after moving the installation. Revoke access from the provider account to disconnect. Remove the corresponding Orbit entry in Credential Manager after stopping the service.

For Microsoft the tenant must permit a desktop application with delegated Mail.ReadBasic and Chat.Read and the loopback redirect http://127.0.0.1:4321/oauth/microsoft. Set MS_CLIENT_ID and the tenant and chat IDs below, then restart. Only use an organization-approved registration. Google Calendar is disabled with the desktop Gmail configuration. The alternative manual token settings below apply to installations without this client file.

The local import.mjs command reads a JSON array on standard input. Each object provides source, stable provider key in key, title, optional notes and optional original HTTPS url. It shares the poller's deduplication keys. One-time imports do not enable automatic polling. Avoid putting mail in shell history.

Use one account per provider. Register your own clients under the account or organization's policy. Orbit consumes credentials on the server. It has no hosted consent callback. ChatGPT connections do not supply Orbit tokens. Keep secrets in the server environment or a local, untracked .env loaded at startup. Never put tokens in VITE_ variables, screenshots, cards or chat. Restart after editing. Leave unused variables unset.

| Setting | Purpose |
| --- | --- |
| GOOGLE_ACCESS_TOKEN | Short-lived Google OAuth bearer for Gmail and Google Calendar |
| GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN | Optional Google offline renewal, preferred over access token |
| MS_ACCESS_TOKEN | Short-lived delegated Graph bearer for Outlook and Teams |
| MS_TENANT, MS_CLIENT_ID, MS_REFRESH_TOKEN, MS_CLIENT_SECRET | Optional Graph renewal. Use tenant ID or common. Omit secret for public clients |
| TEAMS_CHAT_IDS | Comma-separated decoded Teams chat IDs, up to five. No channel import |
| SLACK_TOKEN, SLACK_CHANNEL_IDS | Slack bot or user OAuth token and comma-separated channel IDs, up to five |
| ORBIT_DISABLE | Comma-separated exact labels to skip, e.g. Calendar,Teams |
| ORBIT_ACCOUNT | Optional stable account label included in IDs. Change if switching accounts |

## Obtain credentials

1. Google Cloud Console → create a project, enable the requested APIs, configure OAuth consent and add yourself as a test user where required. Create a web client with your own authorized redirect URI. Use the [authorization code flow](https://developers.google.com/identity/protocols/oauth2/web-server) with offline access, state and your exact registered URI. Exchange the returned code using that client. Request [Gmail metadata](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/list) with https://www.googleapis.com/auth/gmail.metadata and [Calendar events](https://developers.google.com/workspace/calendar/api/v3/reference/events/list) with https://www.googleapis.com/auth/calendar.events.readonly as needed. Disable any omitted feed. Testing grants can expire.
2. Microsoft Entra → App registrations → new registration. Choose your tenant, configure a redirect and use the [delegated code flow with PKCE](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow). Request offline_access for renewal and only the required delegated Graph scopes, [Mail.ReadBasic](https://learn.microsoft.com/en-us/graph/api/user-list-messages?view=graph-rest-1.0) and/or [Chat.Read](https://learn.microsoft.com/en-us/graph/api/chat-list-messages?view=graph-rest-1.0). Use a work or school account for Teams. Set chat IDs from approved Teams message links. Refresh token replacements are held in process memory. Renew manually on restart if a grant no longer works.
3. Slack → create an internal app, add the matching [history scopes](https://docs.slack.dev/reference/methods/conversations.history/) such as channels:history or groups:history. Install with workspace permission and invite the bot only to selected channels. Copy IDs from channel details. Replace expired tokens manually.

## Behavior

### Gmail catch-up

Orbit reads Gmail metadata only. Each sync checks the mailbox profile, then pages through [Gmail history](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.history/list) for arrivals and messages moved into the inbox. Only messages still in INBOX are imported. Orbit requests From, Subject, Date and delivery time, never bodies. New entries sort by delivery time. No new permission is needed.

On first connection or expired history (404), Orbit [rebuilds from the inbox](https://developers.google.com/workspace/gmail/api/guides/sync) in pages of 50. This can eventually store metadata for the whole inbox. Connections shows progress. Last success reflects the last completed sync, so it stays unchanged while catch-up is underway. Each ten-minute poll or manual sync checks up to three history pages of 50 changes before continuing older pages. Large backlogs pause the older scan until recent changes are caught up. Completed pages checkpoint the last applied change. Empty filtered pages resume by token. A failed batch retries from the last committed checkpoint. Replays preserve local edits, archives, triage and deletion markers.

Schema 3 adds gmail_sync with hashed account identifiers, history IDs and paging progress. The first Gmail address seen after upgrade for each ORBIT_ACCOUNT inherits that label's old import keys. Keep the same mailbox connected for the first run. Later mailboxes have separate cursors and keys. Existing messages stay in this single-user workspace when switching accounts. To recover, stop Orbit and restore a pre-upgrade backup using the [README.md](../README.md#connected-workspace) procedure. Restarting with the current version reapplies the migration. Treat the database and backups as private.

### Other feeds

Each pull samples fifteen Outlook inbox headers, ten messages per selected chat or channel and fifteen primary calendar events in the upcoming week. Counts include repeats. The same source ID yields the same local key. This is a snapshot inbox, so edits, cancellations, read state and source deletions are not reconciled. Fast channels may skip older items. Sender, date, subject, truncated chat text and source links can be sensitive. Do not enable work accounts unless local storage is permitted. Revoke grants at the provider and remove the corresponding variables to disconnect. Purge local copies separately.

## Offline smoke test

Save this snippet as `src/server/test-providers.mjs` beside `src/server/providers.mjs` and run `node src/server/test-providers.mjs` from the repository root. It replaces fetch only in the test process.

```js
import {sync} from './providers.mjs'
import assert from 'node:assert/strict'
const env = { GOOGLE_CLIENT_ID:'a', GOOGLE_CLIENT_SECRET:'b', GOOGLE_REFRESH_TOKEN:'r',
  MS_ACCESS_TOKEN:'test', SLACK_TOKEN:'test', TEAMS_CHAT_IDS:'chat', SLACK_CHANNEL_IDS:'C1' }
const records = new Map()
const add = item => records.set(item.id, item)
let denied = false, refresh = 0
globalThis.fetch = async (url, options) => {
  if (url.includes('oauth2.googleapis.com')) {
    refresh++
    return Response.json({access_token:'test'})
  }
  assert.equal(options.headers.Authorization, 'Bearer test')
  if (url.includes('slack.com')) return denied ? new Response('',{status:401}) :
    Response.json({ok:true,messages:[{ts:'12.34',text:'test'}]})
  if (url.includes('gmail.googleapis.com')) return Response.json(url.includes('format=metadata')
    ? {id:'1',labelIds:['INBOX'],payload:{headers:[{name:'Subject',value:'Hello'}]}} : {messages:[{id:'1'}]})
  if (url.includes('calendar')) return Response.json({items:[{id:'1',summary:'Review'}]})
  return Response.json({value:[{id:'1',messageType:'message',subject:'Update',body:{content:'Hi'}}]})
}
for (const state of Object.values(await sync(add,{}))) assert.equal(state,'Not configured')
for (const state of Object.values(await sync(add,env))) assert.equal(state,'Synced · 1')
assert.equal(records.size,5)
denied = true
const retry = await sync(add,env)
assert.equal(retry.Slack,'Reconnect')
assert.equal(retry.Gmail,'Synced · 1')
assert.equal(refresh,1)
assert.equal(records.size,5)
```
