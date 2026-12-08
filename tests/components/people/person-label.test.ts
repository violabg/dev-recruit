import { describe, expect, it } from "vitest";
import { peopleNames, personName } from "@/components/people/person-label";

describe("personName", () => {
  it("shows tu for the viewer", () => {
    expect(personName({ id: "u1", name: "Anna Conti" }, "u1")).toBe("tu");
  });

  it("shows the name for anyone else or without a viewer", () => {
    expect(personName({ id: "u1", name: "Anna Conti" }, "u2")).toBe(
      "Anna Conti",
    );
    expect(personName({ id: "u1", name: "Anna Conti" }, "")).toBe(
      "Anna Conti",
    );
  });
});

describe("peopleNames", () => {
  it("joins the names with the viewer as tu", () => {
    expect(
      peopleNames(
        [
          { id: "u1", name: "Marco Rossi" },
          { id: "u2", name: "Giulia Bianchi" },
        ],
        "u2",
      ),
    ).toBe("Marco Rossi, tu");
  });
});
