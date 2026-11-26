import { describe, expect, it } from "vitest";

import { STOPWORDS, queryTerms, tokenize } from "@openbuddy/core/node";

import { hasSharedFixture, loadSeed } from "./helpers";

/**
 * The tokeniser is implemented twice — once per language — because the inverted index
 * it feeds must be computed identically by both hosts (that is why the project does not
 * use FTS5). These cases are the contract; `openmemory/tests/test_sql_parity.py` runs the
 * same list through the Python implementation.
 */
describe("tokenize", () => {
  const shared = () => loadSeed().token_cases;

  it("matches the shared cross-language cases", () => {
    if (!hasSharedFixture) return; // sibling checkout missing: covered by inline cases
    for (const testCase of shared()) {
      expect(tokenize(testCase.text), testCase.text).toEqual(testCase.tokens);
      expect(queryTerms(testCase.text), testCase.text).toEqual(testCase.query_terms);
    }
  });

  it("keeps Latin runs of two or more characters", () => {
    expect(tokenize("Pytest -q")).toEqual(["pytest"]);
    expect(tokenize("a bb")).toEqual(["bb"]);
  });

  it("splits CJK into overlapping bigrams, single characters standing alone", () => {
    expect(tokenize("测试")).toEqual(["测试"]);
    expect(tokenize("测试一下")).toEqual(["测试", "试一", "一下"]);
    expect(tokenize("测")).toEqual(["测"]);
  });

  it("pins the order: Latin terms first, then CJK", () => {
    // Order is part of the contract because the index rows are inserted in this order
    // and the Python side does the same; a stable order keeps fixtures diffable.
    expect(tokenize("fastapi 版本")).toEqual(["fastapi", "版本"]);
  });

  it("deduplicates while preserving first-seen order", () => {
    expect(tokenize("build build BUILD test")).toEqual(["build", "test"]);
  });

  it("drops punctuation and emoji entirely", () => {
    expect(tokenize("🚀 deploy the build!")).toEqual(["deploy", "the", "build"]);
  });

  it("returns an empty list for empty input", () => {
    expect(tokenize("")).toEqual([]);
    expect(tokenize("...")).toEqual([]);
  });
});

describe("queryTerms", () => {
  it("removes stopwords only at query time", () => {
    expect(tokenize("the build")).toEqual(["the", "build"]);
    expect(queryTerms("the build")).toEqual(["build"]);
  });

  it("keeps the stopword list identical to the Python side", () => {
    // Mirrors `tokens.STOPWORDS`; adding a word on one side only would make the two
    // hosts rank the same query differently.
    expect([...STOPWORDS].sort()).toEqual(
      ["and", "are", "but", "for", "not", "that", "the", "this", "was", "with", "you", "它", "我们"].sort(),
    );
  });

  it("drops a stopword without touching the bigrams it sat inside", () => {
    // "我们" is a stopword; "们使" / "使用" are bigrams of the same run and stay.
    expect(queryTerms("我们使用 sqlite")).toEqual(["sqlite", "们使", "使用"]);
  });
});
