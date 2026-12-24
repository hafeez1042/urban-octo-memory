import type { AuthError } from "@azure/msal-browser";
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

const loadMsal = () =>
  import("@azure/msal-browser").catch(() => {
    throw ApiError.unreachable();
  });

const connect = async () => {
  const { PublicClientApplication, CacheLookupPolicy } = await loadMsal();
  const client = new PublicClientApplication({
    auth: {
      clientId: VITE_ENTRA_CLIENT_ID,
      authority: `https://login.microsoftonline.com/${VITE_ENTRA_TENANT_ID}`,
      redirectUri: window.location.origin,
      postLogoutRedirectUri: window.location.origin,
    },
    cache: { cacheLocation: "sessionStorage" },
  });
  await client.initialize();
  const redirect = await client.handleRedirectPromise().catch((error: Error) => {
    // Cancelled, or refused by Microsoft. What follows its first sentence is for support.
    toast.error(error.message.split("Trace ID")[0]);
    return null;
  });
  const account = redirect?.account ?? client.getAllAccounts()[0];
  if (account) client.setActiveAccount(account);
  // Not through a hidden iframe, which our Content-Security-Policy blocks.
  return { client, cacheLookupPolicy: CacheLookupPolicy.AccessTokenAndRefreshToken };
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
    signIn: async () => (await getConnection()).client.loginRedirect({ scopes }),
    signOut: async () => (await getConnection()).client.logoutRedirect(),
  };
};
