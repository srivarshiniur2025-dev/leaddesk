# Part 3 — Login bug hunt

- Plaintext password lookup: store a salted bcrypt hash and compare it after finding the user.
- Unvalidated request body: require bounded strings and normalize email; reject objects to prevent MongoDB operator injection.
- Raw user ID cookie: issue a cryptographically random server-side session, not a forgeable identifier.
- Missing cookie protections: set HttpOnly, Secure in production, SameSite and expiry.
- Full user document returned: expose only explicitly safe fields.
- Detailed error echoes email and implies password failure: use one generic 401 for invalid credentials.
- Failure returns HTTP 200: use appropriate 400, 401, 429 and 500 responses.
- No exception handling: catch database and authentication failures without exposing internals.
- No brute-force protection: apply distributed rate limiting before password verification.
- No CSRF protection or session rotation: enforce trusted origin and regenerate the session on login.

## Corrected Express example

Assumes HTTPS, trusted proxy configuration, JSON body limit, a distributed loginLimiter, a trusted-origin middleware, express-session with a persistent store, and a precomputed dummy bcrypt hash of the same cost as real hashes.

```js
app.post('/api/login', loginLimiter, requireTrustedOrigin, async (req, res) => {
  try {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        typeof password !== 'string' || !password ||
        Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({ ok: false, error: 'Invalid input' });
    }
    const user = await db.users.findOne({ email: email.trim().toLowerCase() });
    const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !valid) {
      return res.status(401).json({ ok: false, error: 'Invalid credentials' });
    }
    await new Promise((resolve, reject) =>
      req.session.regenerate(err => err ? reject(err) : resolve()));
    req.session.userId = String(user._id);
    await new Promise((resolve, reject) =>
      req.session.save(err => err ? reject(err) : resolve()));
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ ok: false, error: 'Sign-in unavailable' });
  }
});
```

Configure express-session with a strong environment secret, resave: false, saveUninitialized: false, and cookie options httpOnly: true, secure: true, sameSite: 'lax', maxAge: 28800000. Revoke the session on logout. LeadDesk itself uses Next.js rather than Express.
