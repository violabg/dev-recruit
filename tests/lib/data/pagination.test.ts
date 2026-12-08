import { describe, expect, it } from "vitest";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import {
  pageMeta,
  paginate,
  parsePageParam,
  toPaging,
} from "@/lib/data/pagination";

describe("toPaging", () => {
  it("normalizes a missing or invalid page and size", () => {
    expect(toPaging()).toEqual({
      page: 1,
      pageSize: DEFAULT_PAGE_SIZE,
      skip: 0,
      take: DEFAULT_PAGE_SIZE,
    });
    expect(toPaging(-2, 0)).toEqual(toPaging());
  });

  it("computes skip and take", () => {
    expect(toPaging(3, 5)).toEqual({ page: 3, pageSize: 5, skip: 10, take: 5 });
  });
});

describe("pageMeta", () => {
  it("reports one page for an empty read", () => {
    expect(pageMeta(0, toPaging())).toEqual({
      totalCount: 0,
      currentPage: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    });
  });

  it("flags the previous and next pages", () => {
    expect(pageMeta(11, toPaging(2, 5))).toMatchObject({
      totalPages: 3,
      hasNextPage: true,
      hasPrevPage: true,
    });
  });
});

describe("parsePageParam", () => {
  it("reads the first value, 1 when missing or invalid", () => {
    expect(parsePageParam("3")).toBe(3);
    expect(parsePageParam(["4", "5"])).toBe(4);
    expect(parsePageParam(undefined)).toBe(1);
    expect(parsePageParam("abc")).toBe(1);
    expect(parsePageParam("-2")).toBe(1);
  });
});

describe("paginate", () => {
  it("shows the last page when the page is past the end", () => {
    const result = paginate([1, 2, 3, 4, 5], 9, 2);
    expect(result.rows).toEqual([5]);
    expect(result.currentPage).toBe(3);
  });
});
