# Design and security notes

The security model, in brief:

- **Accounts:** sign-up codes are stored as hashes with an attempt limit and expiry; every sign-in
  path (email, Google, password-setup link) goes through one gate that checks approval, blocks and
  removal. Auth answers never reveal whether an email has an account.
- **Sessions:** signed JWTs in httpOnly, secure cookies; cross-site writes are rejected in middleware.
- **Rate limits** on sign-in, codes, uploads and AI reads.
- **Privacy:** resumes are stored privately and served only to their owner and the referrer they
  applied to; a job poster's contact details never appear in feed responses; API responses are built
  through mappers, never raw database rows. For match scoring the AI sees only skills, years,
  role and city; resume text (which includes the member's contact details) is sent to Gemini only
  to fill in their own profile.
- **Payments:** Razorpay signatures are verified on the server, and mock payments are refused in
  production.
- **Secrets** live only in environment variables, never in the code.
