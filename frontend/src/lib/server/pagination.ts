const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const isRequestKey = (value: string) => uuid.test(value);

export function pageSize(value: string | null) {
  if (!value || !/^\d{1,3}$/.test(value)) return 25;
  return Math.max(1, Math.min(100, Number(value)));
}

export function pageCursor(at: string, id: string) {
  return Buffer.from(JSON.stringify({ at, id })).toString("base64url");
}

export function readCursor(
  value: string | null,
): { at: string; id: string } | null {
  if (!value) return null;
  if (value.length > 180 || !/^[a-z0-9_-]+$/i.test(value))
    throw new Error("Invalid cursor");
  const data = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
  if (
    !data ||
    typeof data.at !== "string" ||
    typeof data.id !== "string" ||
    !uuid.test(data.id) ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(
      data.at,
    ) ||
    !Number.isFinite(Date.parse(data.at))
  )
    throw new Error("Invalid cursor");
  return data;
}
