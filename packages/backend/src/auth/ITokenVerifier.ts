export interface IPrincipal {
  externalId: string;
  email: string;
  name: string;
  roles: string[];
}

/** Resolves a bearer token to a principal, or rejects. */
export interface ITokenVerifier {
  verify(token: string): Promise<IPrincipal>;
}
