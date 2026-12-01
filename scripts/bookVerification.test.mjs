import assert from "node:assert/strict";
import test from "node:test";
import { validateISBN } from "../src/lib/isbnCore.ts";
import { verifyBookConsistency } from "../src/lib/bookVerification.ts";

test("validateISBN accepts valid ISBN-13 and strips hyphens/spaces", () => {
  const res = validateISBN("978-1-0351-2362-9");
  assert.equal(res.valid, true);
  assert.equal(res.format, "ISBN-13");
  assert.equal(res.cleaned, "9781035123629");
  assert.equal(res.isbn13, "9781035123629");
});

test("validateISBN rejects invalid ISBN-13 checksum", () => {
  const res = validateISBN("9781035123620");
  assert.equal(res.valid, false);
  assert.equal(res.isbn13, null);
});

test("validateISBN accepts valid ISBN-10 with X check digit and converts to ISBN-13", () => {
  const res = validateISBN("0-306-40615-2");
  assert.equal(res.valid, true);
  assert.equal(res.format, "ISBN-10");
  assert.equal(res.isbn10, "0306406152");
  assert.equal(res.isbn13, "9780306406157");
});

test("verifyBookConsistency detects Skillful 3 cover vs Q: Skills for Success mismatch", () => {
  const result = verifyBookConsistency(
    {
      series: "Skillful",
      title: "Skillful 3 Reading and Writing",
      levelOrVolume: "3",
      skillFocus: "Reading and Writing",
      edition: "Third Edition",
      publisher: "Macmillan Education",
    },
    {
      isbn: "9780194156424",
      title: "Q: Skills for Success Level 3 Reading and Writing (4th Edition)",
      publisher: "Oxford University Press",
      edition: "Fourth Edition",
    }
  );

  assert.equal(result.hasConflict, true);
  assert.equal(result.confidence, "low");
  assert.ok(result.conflictReasons.length >= 2);
});

test("verifyBookConsistency passes when Skillful 3 cover matches Macmillan Skillful 3 record", () => {
  const result = verifyBookConsistency(
    {
      series: "Skillful",
      title: "Skillful 3 Reading and Writing",
      levelOrVolume: "3",
      skillFocus: "Reading and Writing",
      edition: "Third Edition",
      publisher: "Macmillan Education",
    },
    {
      isbn: "9781035123629",
      title: "Skillful 3 Reading and Writing (Third Edition)",
      publisher: "Macmillan Education",
      edition: "Third Edition",
    }
  );

  assert.equal(result.hasConflict, false);
  assert.equal(result.conflictReasons.length, 0);
  assert.equal(result.confidence, "high");
});

test("verifyBookConsistency detects skill focus mismatch within same series", () => {
  const result = verifyBookConsistency(
    {
      series: "Skillful",
      title: "Skillful 3 Reading and Writing",
      levelOrVolume: "3",
      skillFocus: "Reading and Writing",
      publisher: "Macmillan Education",
    },
    {
      isbn: "9781035123636",
      title: "Skillful 3 Listening and Speaking (Third Edition)",
      publisher: "Macmillan Education",
    }
  );

  assert.equal(result.hasConflict, true);
  assert.ok(result.conflictReasons.some((r) => r.includes("技能方向") || r.includes("skill") || r.includes("Listening")));
});
