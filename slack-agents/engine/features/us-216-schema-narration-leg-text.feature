Feature: US-216 — A leg whose text is schema narration and framing about producing its deliverable, with no judged artifact, is not usable
  US-FW-136 (Gate 3, R-CEO-2 re-run 30): the only included leg was
  the CMO leg, which executed no tools at all. Its returned text
  opens "I have loaded the schema for the fileWrite tool. To
  proceed, I will write a message regarding the one-pager…",
  continues with generic framing sections (audience = the execPM,
  single point = "clarity of the timeline and key milestones"),
  and closes "Now, I will use the fileWrite tool to write this
  message to the file." US-213's leg-text schema rule needs two
  hits from a narrow pattern list written for re-run 27's
  phrasings, so this leg — no artifact, no receipts, narration
  and framing end to end — assembled as content.

  Scenario: The re-run 30 schema-narration leg with no artifact is not usable
    Given a completed messaging leg whose returned text is the re-run 30 CMO text verbatim (schema narration opener, generic framing sections, planned-write closer) and which carries no receipts and no judged artifact content
    When its usability is judged with the task text supplied
    Then it is not usable

  Scenario: The re-run 30 leg assembles as an unusable gap
    Given the re-run 30 CMO leg with no artifact
    When the team package is assembled
    Then the leg is not included, it is a gap with reason unusable, the package is not complete, and the "I have loaded the schema for the fileWrite tool" text is not package content

  Scenario: The schema-narration / no-artifact judgement needs no task text
    Given the re-run 30 CMO leg with no artifact
    When its usability is judged with no task text supplied at all
    Then it is not usable

  Scenario: A non-write receipt does not supply the missing artifact
    Given a completed leg whose returned text is the same narration-and-framing shape in plain prose and whose only receipt is a fileList execution, so it carries no judged artifact content
    When its usability is judged with the task text supplied
    Then it is not usable

  Scenario: A genuine text-only deliverable stays usable and included
    Given a completed leg that delivers in text only — a substantive body carrying the task's distinctive subject terms and audience pain points, with no artifact and no receipts
    When its usability is judged and the team package is assembled
    Then it is usable and the leg is included

  Scenario: One trailing planned-action sentence does not condemn a substantive text-only leg
    Given a completed text-only leg whose substantive deliverable body carries one trailing planned-action sentence
    When its usability is judged with the task text supplied
    Then it is usable
