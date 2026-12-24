import type { AuthError, PublicClientApplication } from "@azure/msal-browser";
import { toast } from "@repo/ui/primitives/sonner";
import { ApiError } from "@/errors/ApiError";
import type { IAuthClient } from "./auth";

const { VITE_ENTRA_TENANT_ID, VITE_ENTRA_CLIENT_ID = "", VITE_ENTRA_SCOPE = "" } = import.meta.env;
const scopes = [VITE_ENTRA_SCOPE];
/** Microsoft could not be asked, so the session may still be good. */
const UNREACHABLE = [
  "no_network_connectivity",
  "network_error",
  "post_request_failed",
  "get_request_failed",
  "temporarily_unavailable",
];

/** How long a person may take in the small window, with a password and a second factor. */
const SIGN_IN_LIMIT_MS = 15 * 60_000;

/** The small window was closed, or nobody signed in there. The button is still on the page. */
const GIVEN_UP = ["interaction_in_progress_cancelled", "timed_out"];

/** What follows Microsoft's first sentence is for support. */
const toReadable = (error: Error) => new Error(error.message.split("Trace ID")[0]);

/**
 * Microsoft sends the browser back here with its answer. The library passes it on: to the page behind
 * this small window, which then closes, or to the page the person was on.
 */
const passOnAnswer = async () => {
  const { broadcastResponseToMainFrame } = await import("@azure/msal-browser/redirect-bridge");
  const isPassedOn = await broadcastResponseToMainFrame().then(
    () => true,
    () => false,
  );
  if (isPassedOn) await new Promise(() => {});
};

const loadMsal = () =>
  import("@azure/msal-browser").catch(() => {
    throw ApiError.unreachable();
  });

const connect = async () => {
  if (/[#&]state=/.test(window.location.hash)) await passOnAnswer();
  const { PublicClientApplication, CacheLookupPolicy } = await loadMsal();
  const client = new PublicClientApplication({
    auth: {
      clientId: VITE_ENTRA_CLIENT_ID,
      authority: `https://login.microsoftonline.com/${VITE_ENTRA_TENANT_ID}`,
      redirectUri: window.location.origin,
      postLogoutRedirectUri: window.location.origin,
    },
    cache: { cacheLocation: "sessionStorage" },
    system: { popupBridgeTimeout: SIGN_IN_LIMIT_MS },
  });
  await client.initialize();
  const redirect = await client.handleRedirectPromise().catch((error: Error) => {
    // Cancelled, or refused by Microsoft.
    toast.error(toReadable(error).message);
    return null;
  });
  const account = redirect?.account ?? client.getAllAccounts()[0];
  if (account) client.setActiveAccount(account);
  // Not through a hidden iframe, which our Content-Security-Policy blocks.
  return { client, cacheLookupPolicy: CacheLookupPolicy.AccessTokenAndRefreshToken };
};

/** The page stays open behind a small window. Where that is blocked, the whole page goes to Microsoft. */
const signInBeside = async (client: PublicClientApplication) => {
  const account = client.getActiveAccount() ?? undefined;
  try {
    const result = await client.loginPopup({ scopes, account, overrideInteractionInProgress: true });
    client.setActiveAccount(result.account);
  } catch (error) {
    const { errorCode } = error as AuthError;
    if (errorCode === "popup_window_error") return client.loginRedirect({ scopes });
    if (!GIVEN_UP.includes(errorCode)) throw toReadable(error as Error);
  }
};

export const createEntraAuthClient = (): IAuthClient => {
  let connection: ReturnType<typeof connect> | undefined;
  const getConnection = () => {
    connection ??= connect().catch((error: unknown) => {
      connection = undefined;
      throw error;
    });
    return connection;
  };

  return {
    getToken: async () => {
      const { client, cacheLookupPolicy } = await getConnection();
      const account = client.getActiveAccount();
      if (!account) return null;
      const result = await client
        .acquireTokenSilent({ scopes, account, cacheLookupPolicy })
        .catch(({ errorCode }: AuthError) => {
          if (UNREACHABLE.includes(errorCode)) throw ApiError.unreachable();
          // The session has ended; the person signs in again.
          return null;
        });
      return result?.accessToken ?? null;
    },
    signIn: async ({ keepPage } = {}) => {
      const { client } = await getConnection();
      return keepPage ? signInBeside(client) : client.loginRedirect({ scopes });
    },
    signOut: async () => (await getConnection()).client.logoutRedirect(),
  };
};
