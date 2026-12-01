import shallowEqual from "./shallowEqual";

describe("shallowEqual", () => {
  it("should return true for the same array reference", () => {
    const array = [1, 2, 3];
    expect(shallowEqual(array, array)).toBe(true);
  });

  it("should return true for two empty arrays", () => {
    expect(shallowEqual([], [])).toBe(true);
  });

  it("should return false for arrays of different lengths", () => {
    expect(shallowEqual([1, 2], [1, 2, 3])).toBe(false);
    expect(shallowEqual([1, 2, 3], [1, 2])).toBe(false);
    expect(shallowEqual([], [1])).toBe(false);
  });

  it("should return true for the same primitives in the same order", () => {
    expect(shallowEqual([1, "a", true, null], [1, "a", true, null])).toBe(true);
  });

  it("should return false for the same primitives in a different order", () => {
    expect(shallowEqual([1, 2, 3], [3, 2, 1])).toBe(false);
  });

  it("should return true for the same object instances", () => {
    const a = { id: 1 };
    const b = { id: 2 };
    expect(shallowEqual([a, b], [a, b])).toBe(true);
  });

  it("should return false for deep-equal but distinct objects", () => {
    expect(shallowEqual([{ id: 1 }], [{ id: 1 }])).toBe(false);
  });
});
