// @map The login from the browser: Logga in, Glömt lösenord and Nytt lösenord (components/auth). Talks to
// app/api/auth/[...all]/route.ts on the same site, so no address is needed.
import { createAuthClient } from "better-auth/client";

export const authClient = createAuthClient();
