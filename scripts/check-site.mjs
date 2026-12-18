// Run against a production export with NEXT_PUBLIC_API_URL set.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const read = (name) => readFileSync("out/" + name, "utf8");
const home = read("index.html");
for (const text of [
  "Try a day in Drevark",
  "Project finances",
  "Dispatch board",
  "Work order",
  "Sample data",
  "Forecast",
  "$4,200.00",
])
  assert.ok(home.includes(text), text);
const features = read("features.html");
const pricing = read("pricing.html");
assert.match(home, /Service calls\./);
assert.match(home, /drevark-building\.webp/);
assert.match(features, /id="story"/);
assert.match(features, /id="roles"/);
assert.match(features, /id="switch"/);
assert.match(pricing, /name="plenum-sales"/);
assert.match(pricing, /id="contact"/);
assert.match(pricing, /action="\/thanks.html"/);
for (const html of [home, features, pricing]) {
  assert.equal(html.match(/<h1\b/g)?.length, 1);
  assert.ok(html.includes('href="https://app.drevark.com/"'));
  assert.ok(html.includes('href="https://app.drevark.com/signup"'));
  assert.ok(!html.includes('href="/login"'));
}
const cache = JSON.parse(read("precache.json")).files;
for (const route of [
  "/",
  "/my",
  "/login",
  "/features",
  "/pricing",
  "/drevark-building.webp",
]) {
  assert.ok(cache.includes(route), route);
}
console.log(
  "Public pages, app links, sales form and offline manifest verified.",
);
