import type { Page, Route } from "@playwright/test";

export const ENTRA_ENV = {
  VITE_AUTH_MODE: "entra",
  VITE_ENTRA_TENANT_ID: "11111111-1111-4111-8111-111111111111",
  VITE_ENTRA_CLIENT_ID: "22222222-2222-4222-8222-222222222222",
  VITE_ENTRA_SCOPE: "api://33333333-3333-4333-8333-333333333333/access",
};
const HOST = "https://login.microsoftonline.com";
const ONE_HOUR = 3600;
const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const clientInfo = encode({ uid: "ada", utid: ENTRA_ENV.VITE_ENTRA_TENANT_ID });

interface IMicrosoft {
  /** What the person does on Microsoft's page. */
  person: "signs in" | "cancels" | "waits";
  /** What happens to a request for a token. */
  tokens: "given" | "refused" | "unreachable";
  expiresIn: number;
  /** Where the browser was sent, without what only the protocol needs. */
  visits: URL[];
}

const goTo = (route: Route, address: string) =>
  route.fulfill({
    contentType: "text/html",
    body: `<script>location.replace(${JSON.stringify(address)})</script>`,
  });

const answerSignIn = (route: Route, { person }: IMicrosoft, { searchParams }: URL) => {
  if (person === "waits") return route.fulfill({ contentType: "text/html", body: "<h1>Microsoft</h1>" });
  const answer: Record<string, string> =
    person === "signs in"
      ? { code: "1", client_info: clientInfo }
      : {
          error: "access_denied",
          error_description:
            "AADSTS65004: User declined to consent to access the app. Trace ID: 9f1c Timestamp: now",
        };
  const fragment = new URLSearchParams({ ...answer, state: searchParams.get("state") ?? "" });
  return goTo(route, `${searchParams.get("redirect_uri")}#${fragment}`);
};

const answerToken = (route: Route, { tokens, expiresIn }: IMicrosoft, nonce: string) => {
  const headers = { "access-control-allow-origin": "*" };
  if (tokens === "unreachable") return route.abort();
  if (tokens === "refused") {
    const json = {
      error: "invalid_grant",
      error_description: "AADSTS700084: The refresh token has expired.",
    };
    return route.fulfill({ status: 400, headers, json });
  }
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    aud: ENTRA_ENV.VITE_ENTRA_CLIENT_ID,
    iss: `${HOST}/${ENTRA_ENV.VITE_ENTRA_TENANT_ID}/v2.0`,
    tid: ENTRA_ENV.VITE_ENTRA_TENANT_ID,
    oid: "ada",
    name: "Ada",
    preferred_username: "ada@example.com",
    iat: now,
    exp: now + ONE_HOUR,
    nonce,
  };
  const json = {
    token_type: "Bearer",
    scope: ENTRA_ENV.VITE_ENTRA_SCOPE,
    expires_in: expiresIn,
    access_token: `access-${now}`,
    refresh_token: "refresh",
    id_token: `${encode({ alg: "RS256" })}.${encode(claims)}.signature`,
    client_info: clientInfo,
  };
  return route.fulfill({ headers, json });
};

/** Stands in for Microsoft's sign-in service, so the real sign-in code runs without an account. */
export const mockMicrosoft = async (page: Page, start: Partial<IMicrosoft> = {}) => {
  const microsoft: IMicrosoft = {
    person: "signs in",
    tokens: "given",
    expiresIn: ONE_HOUR,
    visits: [],
    ...start,
  };
  let nonce = "";
  // Also for the small window of a second sign-in.
  await page.context().route(`${HOST}/**`, (route) => {
    const url = new URL(route.request().url());
    if (route.request().isNavigationRequest()) microsoft.visits.push(url);
    if (url.pathname.endsWith("/authorize")) {
      nonce = url.searchParams.get("nonce") ?? "";
      return answerSignIn(route, microsoft, url);
    }
    if (url.pathname.endsWith("/token")) return answerToken(route, microsoft, nonce);
    if (url.pathname.endsWith("/logout"))
      return goTo(route, url.searchParams.get("post_logout_redirect_uri") ?? "");
    return route.fulfill({ status: 404 });
  });
  return microsoft;
};
