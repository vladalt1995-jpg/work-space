export type LocalGet = (path: string) => Promise<unknown>;

export function localGet(base: string, token: string): LocalGet {
  return async (path) => {
    const response = await fetch(new URL(path, base), { headers: { Authorization: `Bearer ${token}` } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : `Local API ${response.status}`);
    return body;
  };
}
