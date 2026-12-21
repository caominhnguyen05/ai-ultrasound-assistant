import { Auth0Client } from "@auth0/nextjs-auth0/server";

/** Auth0 session in an encrypted cookie. The access token stays on the server (D89 items 4, 5):
 *  the browser can neither fetch it nor see it. Values come from AUTH0_* environment variables. */
export const auth0 = new Auth0Client({
  authorizationParameters: {
    audience: process.env.AUTH0_AUDIENCE,
    scope: "openid profile email",
  },
  session: { rolling: false, absoluteDuration: 60 * 60 * 12 },
  enableAccessTokenEndpoint: false,
});
