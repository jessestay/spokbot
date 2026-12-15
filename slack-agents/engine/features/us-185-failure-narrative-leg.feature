Feature: US-185 — Failure-narrative legs on invented inputs assemble as gaps
  US-FW-105 (Gate 3, R-CEO-2 re-run 22): the package included a
  messaging leg whose text only recounts failing to fetch
  "https://original-request-url/one-pager" — a URL that appears
  nowhere in the request or the leg's task, attempted alongside
  an example.com URL, all fetches failed. No messaging work was
  in the included text. The placeholder-domain rule did not
  catch it because "original-request-url" is not a placeholder
  domain.

  Scenario: A failure narrative on an invented URL is not usable
    Given a completed messaging leg with no judged artifact content, only failed recorded tool executions, and prose recounting a failed fetch of a URL present in neither its leg task nor the original request
    When its usability is judged against the original request
    Then it is not usable

  Scenario: A failure-narrative leg assembles as a gap
    Given such a failure-narrative leg among the expected steps
    When the team package is assembled
    Then the leg is an explicit gap and its narrative is not package content

  Scenario: The invented input is read from failed receipts
    Given a leg whose invented URL appears only in its failed receipts' arguments while its prose recounts being unable to retrieve the source
    When its usability is judged
    Then it is not usable

  Scenario: An honest failure about a requested URL is not judged by this rule
    Given a leg whose prose recounts a failed fetch of a URL that appears in its own task text
    When its usability is judged
    Then this story's rule makes no judgement

  Scenario: A leg with a successful execution is not judged by this rule
    Given a leg that mentions a failed attempt but also carries a successful recorded tool execution and substantive on-subject prose
    When its usability is judged
    Then this story's rule makes no judgement

  Scenario: No recorded tool work, no judgement from this rule
    Given a leg with failure-sounding prose but no recorded tool executions at all
    When its usability is judged
    Then this story's rule makes no judgement

  Scenario: Judged artifact content is not judged by this rule
    Given a leg with judged artifact content that is a genuine deliverable
    When its usability is judged
    Then this story's rule makes no judgement

  Scenario: No task text, no judgement from this rule
    Given a failure-narrative leg with no leg task text and no assembly task text supplied
    When its usability is judged
    Then this story's rule makes no judgement
