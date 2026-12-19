import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";

const ROOT = process.cwd();
const STORIES = join(ROOT, "components/storyboard/stories");

const stories = readdirSync(STORIES)
  .map((file) => readFileSync(join(STORIES, file), "utf8"))
  .join("\n");

const namesIn = (folder: string) =>
  readdirSync(join(ROOT, folder))
    .filter((file) => file.endsWith(".tsx"))
    .map((file) => file.replace(/\.tsx$/, ""));

describe("component storyboard", () => {
  it.each(namesIn("components/ui"))("shows components/ui/%s", (name) => {
    expect(stories).toContain(`from "@/components/ui/${name}"`);
  });

  it.each(
    // base-controller is the shared wrapper of every other field
    namesIn("components/ui/rhf-inputs").filter(
      (name) => name !== "base-controller",
    ),
  )("shows the form field %s", (name) => {
    const component = name.replace(/(?:^|-)(\w)/g, (_, letter: string) =>
      letter.toUpperCase(),
    );
    expect(stories).toContain(`<${component}`);
  });

  it("has pages in development only", () => {
    const pages = readdirSync(join(ROOT, "app/storyboard"), {
      recursive: true,
      withFileTypes: true,
    }).filter((entry) => entry.isFile());
    expect(pages.length).toBeGreaterThan(0);
    for (const page of pages) expect(page.name).toMatch(/\.dev\.tsx$/);
    expect(nextConfig.pageExtensions).toBeUndefined();
  });
});
