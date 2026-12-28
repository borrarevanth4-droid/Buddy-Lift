/**
 * LinkedIn "connect your profile" (onboarding). Popup flow: /api/auth/linkedin/url → LinkedIn →
 * /api/auth/linkedin/callback, which posts the profile to the opener window and closes.
 * It never signs anyone in or creates accounts.
 */
export const STATE_COOKIE = 'bl_li_state';

function redirectUri() {
  return process.env.LINKEDIN_REDIRECT_URI || 'http://localhost:5185/api/auth/linkedin/callback';
}

export function linkedInConfigured() {
  const id = process.env.LINKEDIN_CLIENT_ID;
  return !!(id && id !== 'YOUR_CLIENT_ID_HERE' && process.env.LINKEDIN_CLIENT_SECRET);
}

export function authorizeUrl(state) {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.LINKEDIN_CLIENT_ID,
    redirect_uri: redirectUri(),
    scope: 'openid profile email',
    state,
  });
  return `https://www.linkedin.com/oauth/v2/authorization?${params}`;
}

export async function fetchLinkedInProfile(code) {
  const tokenRes = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri(),
      client_id: process.env.LINKEDIN_CLIENT_ID,
      client_secret: process.env.LINKEDIN_CLIENT_SECRET,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!tokenRes.ok) throw new Error(`LinkedIn token exchange failed: ${tokenRes.status}`);
  const { access_token: accessToken } = await tokenRes.json();
  if (!accessToken) throw new Error('No access token in LinkedIn response');

  const profileRes = await fetch('https://api.linkedin.com/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!profileRes.ok) throw new Error(`LinkedIn profile fetch failed: ${profileRes.status}`);
  const info = await profileRes.json();
  const text = (k) => (typeof info[k] === 'string' ? info[k] : '');
  return {
    // Built from the OpenID "sub" (a member id, not the public vanity URL), as before.
    linkedinUrl: text('sub') ? `https://www.linkedin.com/in/${text('sub')}` : '',
    firstName: text('given_name'),
    lastName: text('family_name'),
    email: text('email'),
    avatarUrl: text('picture'),
  };
}

// JSON is valid JavaScript except that "<" could end the script tag and U+2028/U+2029 end a line.
const LINE_SEPARATORS = new RegExp(`[${String.fromCharCode(0x2028)}${String.fromCharCode(0x2029)}]`, 'g');
function escapeForScript(jsonText) {
  const backslashU = '\\' + 'u';
  return jsonText.replace(/</g, backslashU + '003c').replace(LINE_SEPARATORS, (c) => backslashU + c.charCodeAt(0).toString(16));
}

/** Popup page that hands the result to the opener (only at the app's own origin) and closes. */
export function postMessagePage(data, targetOrigin) {
  const payload = escapeForScript(JSON.stringify(data));
  const origin = escapeForScript(JSON.stringify(targetOrigin));
  return `<!DOCTYPE html>
<html>
<head><title>BuddyLift — LinkedIn</title></head>
<body>
  <p style="font-family: system-ui; text-align: center; margin-top: 40px; color: #555;">Connecting your LinkedIn account...</p>
  <script>
    try {
      if (window.opener) window.opener.postMessage({ type: 'LINKEDIN_OAUTH_RESULT', data: ${payload} }, ${origin});
    } catch (e) {}
    setTimeout(function () { window.close(); }, 1500);
  </script>
</body>
</html>`;
}
