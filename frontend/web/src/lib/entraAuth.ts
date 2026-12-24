import type { PublicClientApplication } from "@azure/msal-browser";
import type { IAuthClient } from "./auth";

const { VITE_ENTRA_TENANT_ID, VITE_ENTRA_CLIENT_ID = "", VITE_ENTRA_SCOPE = "" } = import.meta.env;
const scopes = [VITE_ENTRA_SCOPE];

const connect = async () => {
  const { PublicClientApplication: Client } = await import("@azure/msal-browser");
  const client = new Client({
    auth: {
      clientId: VITE_ENTRA_CLIENT_ID,
      authority: `https://login.microsoftonline.com/${VITE_ENTRA_TENANT_ID}`,
      redirectUri: window.location.origin,
    },
    cache: { cacheLocation: "sessionStorage" },
  });
  await client.initialize();
  const redirect = await client.handleRedirectPromise();
  const account = redirect?.account ?? client.getAllAccounts()[0];
  if (account) client.setActiveAccount(account);
  return client;
};

export const createEntraAuthClient = (): IAuthClient => {
  let connection: Promise<PublicClientApplication> | undefined;
  const getClient = () => (connection ??= connect());

  return {
    getToken: async () => {
      const client = await getClient();
      const account = client.getActiveAccount();
      if (!account) return null;
      // A silent refresh fails once the session ends; the person then signs in again.
      const result = await client.acquireTokenSilent({ scopes, account }).catch(() => null);
      return result?.accessToken ?? null;
    },
    signIn: async () => (await getClient()).loginRedirect({ scopes }),
    signOut: async () => (await getClient()).logoutRedirect(),
  };
};
