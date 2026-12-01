import { assetPath } from "@/lib/paths";
import type { RawPoint } from "./model";

// GPX downloads, built in the browser from the trail's full-detail points (one every ~25 m, with elevation).
// One track per day, so apps show the days as separate lines.

let cache: Promise<RawPoint[]> | undefined;
function points() {
  cache ??= fetch(assetPath("/geo/trail.json"))
    .then((r) => r.json() as Promise<{ points: RawPoint[] }>)
    .then((j) => j.points);
  return cache;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function trk(name: string, pts: RawPoint[]) {
  const body = pts.map((p) => `      <trkpt lat="${p[1]}" lon="${p[0]}">${p[2] == null ? "" : `<ele>${p[2]}</ele>`}</trkpt>`).join("\n");
  return `  <trk>\n    <name>${esc(name)}</name>\n    <type>hiking</type>\n    <trkseg>\n${body}\n    </trkseg>\n  </trk>`;
}

function save(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/gpx+xml" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The whole route, or one day of it. */
export async function downloadGpx(opts: { day?: number; title: string }) {
  const all = await points();
  const days = opts.day ? [opts.day] : [...new Set(all.map((p) => p[4]))];
  const tracks = days.map((day) => trk(`Day ${day}`, all.filter((p) => p[4] === day)));
  const text = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Walker's Haute Route" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${esc(opts.title)}</name></metadata>
${tracks.join("\n")}
</gpx>
`;
  save(`walkers-haute-route-${opts.day ? `day-${opts.day}` : "full-route"}.gpx`, text);
}
