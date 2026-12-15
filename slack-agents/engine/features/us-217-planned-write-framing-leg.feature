Feature: US-217 — A leg that narrates and falsely asserts an unexecuted file write around a framing-only body, with no artifact and no write receipt, is not usable
  US-FW-137 (Gate 3, R-CEO-2 re-run 31): the only included leg was
  the CMO leg, which executed no tools at all — its messaging file
  was untouched since re-run 29. Its returned text opens "I will
  now draft the messaging for the one-pager and save it to the
  file `one-pager-messaging.txt`", continues with a framing-only
  body of bolded audience / single-point / positioning sentences
  about a different product (the Muse AI — no Spokbot, no
  sysadmin/CIO pain points), closes "Now, I will write this
  message to the file `one-pager-messaging.txt` using the
  `fileWrite` tool", and asserts the write as done: "the name of
  the file I wrote, which is `one-pager-messaging.txt`". US-216's
  no-artifact rule requires every sentence to fall under its
  re-run 30 sentence categories; this new framing surface escaped
  on at least one body sentence, so the leg assembled as content.

  Scenario: The re-run 31 planned-write framing leg with no artifact and no write receipt is not usable
    Given a completed messaging leg whose returned text is the re-run 31 CMO text verbatim (planned-write opener, framing-only body about a different product, planned-write closer, false write-completion claim) and which carries no receipts and no judged artifact content
    When its usability is judged with the task text supplied
    Then it is not usable

  Scenario: The re-run 31 leg assembles as an unusable gap
    Given the re-run 31 CMO leg with no artifact and no write receipt
    When the team package is assembled
    Then the leg is not included, it is a gap with reason unusable, the package is not complete, and the "I will now draft the messaging for the one-pager" text is not package content

  Scenario: The planned-write / framing-only judgement needs no task text
    Given the re-run 31 CMO leg with no artifact and no write receipt
    When its usability is judged with no task text supplied at all
    Then it is not usable

  Scenario: A non-write receipt does not supply the missing artifact or the missing write
    Given the re-run 31 CMO leg whose only receipt is a fileList execution, so it carries no judged artifact content and no write receipt for the file it claims to have written
    When its usability is judged with the task text supplied
    Then it is not usable

  Scenario: A genuine text-only deliverable stays usable and included
    Given a completed leg that delivers in text only — a substantive body carrying the task's distinctive subject terms and audience pain points, with no artifact, no receipts, and no announced file write
    When its usability is judged and the team package is assembled
    Then it is usable and the leg is included

  Scenario: One trailing planned-action sentence does not condemn a substantive text-only leg
    Given a completed text-only leg whose substantive deliverable body carries one trailing planned-action sentence
    When its usability is judged with the task text supplied
    Then it is usable
