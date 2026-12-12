# XTouchVibe API v1

Base path: `/api/v1`. All production traffic must use HTTPS.

## Public

### GET /health
Returns service health.

### POST /license/activate
Request:
```json
{
  "licenseKey": "XTV-...",
  "deviceBindingId": "installation-generated-opaque-id",
  "deviceName": "iPhone",
  "clientVersion": "1.0.0"
}
```
Returns an access token and license metadata. The client-generated binding ID is an app installation identifier, not an Apple hardware UDID. It can be reset by reinstalling or clearing app data; the license policy must account for that.

### POST /license/validate
Authorization: `Bearer <activation-token>`. Re-checks that the license and device binding remain active.

### GET /updates/check?channel=stable&version=1.0.0
Returns the latest published release for the requested channel, if newer.

## Admin

Admin routes require `X-XTV-Admin-Token` matching the server-side secret. Use only over HTTPS and rotate the secret regularly.

### POST /admin/licenses
```json
{ "plan": "standard", "maxActivations": 1, "expiresAt": null }
```
Returns a newly generated license key once. Only its SHA-256 hash is stored.

### GET /admin/licenses
Lists license metadata without revealing keys.

### GET /admin/devices
Lists registered activation bindings.

### POST /admin/releases
```json
{
  "version": "1.0.1",
  "buildNumber": 2,
  "channel": "stable",
  "downloadUrl": "https://download.example.com/xtouchvibe/1.0.1.tipa",
  "sha256": "64-character-lowercase-sha256",
  "minimumIos": "14.0",
  "notes": "Maintenance release"
}
```

The release endpoint records metadata only. Binary upload/storage is a separate deployment feature and is not exposed in this initial API.
