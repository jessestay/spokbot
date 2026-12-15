Feature: A video production specialist role with its own configured LLM (US-138)
  As a CEO running a Spokbot crew, I want a dedicated video
  producer and editor role on the team whose own configured
  LLM is chosen for video work, so that directives to
  produce, edit, or fine-tune short-form video are handled
  by a specialist running the model best suited to that
  craft instead of a generalist role on the crew default.
  (Acceptance suite: engine/tests/video-specialist-role.test.js)

  Scenario: A produce-video directive routes to the specialist
    Given a roster that includes the video specialist role
    When a directive to produce a video is routed
    Then it is assigned to the video specialist role

  Scenario: An edit or fine-tune directive routes to the specialist
    Given a roster that includes the video specialist role
    When a directive to edit or fine-tune an existing video
      is routed
    Then it is assigned to the video specialist role

  Scenario: A non-video directive never routes to the specialist
    Given a roster that includes the video specialist role
    When a directive whose work is not video is routed
    Then it is never assigned to the video specialist role

  Scenario: The specialist's model assignment is its own
    Given per-role configuration where the video specialist
      has its own configured LLM
    When the specialist's effective model is resolved
    Then it is the specialist's configured model,
      independent of other roles' overrides and of the crew
      default

  Scenario: No specialist on the roster, no specialist assignment
    Given a roster with no video specialist role
    When a video directive is routed
    Then the specialist is never named as its assignee and
      the directive follows the normal routing path

  Scenario: A finished video task returns file plus verification
    Given a finished video task
    When its deliverable is checked
    Then it is complete only when it returns both a media
      file and a verification record, and a result missing
      either is reported incomplete, naming what is missing
