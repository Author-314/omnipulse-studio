export const platforms = [
  { id: "youtube", name: "YouTube" },
  { id: "instagram", name: "Instagram" },
  { id: "facebook", name: "Facebook" },
] as const;

export function PlatformIcon({ id }: { id: (typeof platforms)[number]["id"] }) {
  return <span className={"platform-icon platform-" + id} aria-hidden="true" />;
}
