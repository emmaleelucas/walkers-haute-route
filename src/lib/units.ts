export const n0 = (n: number) => Math.round(n).toLocaleString("en-US");
export const n1 = (n: number) => n.toFixed(1);

export function formatDate(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}
