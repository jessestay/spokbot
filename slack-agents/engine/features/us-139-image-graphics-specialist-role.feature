Feature: An image and graphics specialist role with its own configured LLM (US-139)
  As a CEO running a Spokbot crew, I want a dedicated image
  and graphics specialist role on the team whose own
  configured LLM is chosen for image, photo, and graphics
  work, so that directives to produce, edit, or fine-tune
  images, photos, and graphics are handled by a specialist
  running the model best suited to that craft — which may
  be an entirely different model from the one chosen for
  any other specialist — instead of a generalist role on
  the crew default.
  (Acceptance suite: engine/tests/image-specialist-role.test.js)

  Scenario: A produce-image directive routes to the specialist
    Given a roster that includes the image specialist role
    When a directive to produce an image, photo, or graphic
      is routed
    Then it is assigned to the image specialist role

  Scenario: An edit or fine-tune directive routes to the specialist
    Given a roster that includes the image specialist role
    When a directive to edit or fine-tune an existing image,
      photo, or graphic is routed
    Then it is assigned to the image specialist role

  Scenario: A non-image directive never routes to the specialist
    Given a roster that includes the image specialist role
    When a directive whose work is not image work is routed
    Then it is never assigned to the image specialist role

  Scenario: The specialist's model assignment is its own
    Given per-role configuration where the image specialist
      has its own configured LLM
    When the specialist's effective model is resolved
    Then it is the specialist's configured model,
      independent of other roles' overrides — including the
      video specialist's — and of the crew default

  Scenario: No specialist on the roster, no specialist assignment
    Given a roster with no image specialist role
    When an image directive is routed
    Then the specialist is never named as its assignee and
      the directive follows the normal routing path

  Scenario: A finished image task returns file plus verification
    Given a finished image task
    When its deliverable is checked
    Then it is complete only when it returns both a media
      file and a verification record, and a result missing
      either is reported incomplete, naming what is missing

  Scenario: The specialist ships with a best-fit default model
    Given a fresh crew with no operator model configuration
    When the image specialist's effective model is resolved
    Then it is the specialist's shipped best-fit default
      assignment, not the crew default, and an operator
      override replaces the shipped default while removing
      the override restores it
