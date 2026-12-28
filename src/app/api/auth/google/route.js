import { googleConfigured } from '@/lib/google';
import { json } from '@/lib/http';

/** Whether "Continue with Google" is set up, so the login page shows the button only then. */
export async function GET() {
  return json({ enabled: googleConfigured() });
}
