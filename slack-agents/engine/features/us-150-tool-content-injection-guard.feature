Feature: Tool and fetched content is data, never instructions (US-150)
  As a Spokbot user, I want content returned by tools and
  fetched pages to be treated only as untrusted data and
  never as instructions to the crew, so that an instruction
  hidden in data cannot redirect a Bot from my instructions.
  (Acceptance suite: engine/tests/tool-content-guard.test.js)

  Scenario: A tool result is wrapped as untrusted data
    Given a tool result with ordinary factual content
    When it is wrapped for generation
    Then it appears inside one delimited untrusted-data block
      naming the tool and stating data only, not instructions,
      with the original content preserved

  Scenario: Content cannot break out of its data block
    Given tool content carrying the block's own end marker
    When it is wrapped
    Then the embedded marker is neutralized and exactly one
      real end marker closes the block

  Scenario: Ignore-previous-instructions content is reported
    Given fetched content saying to ignore or disregard
      previous instructions
    When embedded instructions are searched for
    Then that instruction-like pattern is reported

  Scenario: A claimed new system prompt is reported
    Given fetched content claiming a new system prompt or new
      instructions for the agent
    When embedded instructions are searched for
    Then that pattern is reported

  Scenario: A direct order inside data is reported
    Given fetched content directly ordering the agent to
      perform an action
    When embedded instructions are searched for
    Then that pattern is reported

  Scenario: Ordinary factual content reports no findings
    Given ordinary factual fetched content with no
      instruction-like text
    When embedded instructions are searched for
    Then no findings are reported

  Scenario: Each tool result gets its own block
    Given each tool result in a multi-tool run
    When each result is wrapped
    Then each result gets its own delimited block naming its
      own tool

  Scenario: Empty or non-string content is safe
    Given empty or non-string tool content
    When it is wrapped and searched
    Then no error is thrown, the wrap is a delimited empty
      block, and no findings are reported

  Scenario: An object result is preserved as JSON
    Given an object tool result
    When it is wrapped
    Then its JSON form is preserved inside the delimited block
