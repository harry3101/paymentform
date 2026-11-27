export function getAdminSecret(): string {
  return process.env.ADMIN_SECRET?.trim() || "changeme-admin-secret";
}

export function isAuthorizedAdmin(request: Request): boolean {
  const header = request.headers.get("x-admin-secret")?.trim() || "";
  const query = new URL(request.url).searchParams.get("secret")?.trim() || "";
  const provided = header || query;
  return Boolean(provided) && provided === getAdminSecret();
}
