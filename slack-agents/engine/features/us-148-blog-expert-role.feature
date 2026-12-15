Feature: A Blog Expert role with a BuzzFeed-editor pass and the no-customer guardrail (US-148)
  As a CEO running a Spokbot crew, I want a dedicated Blog
  Expert role on the team, running its own configured LLM
  chosen for editorial work, so that every blog draft is
  reviewed with a BuzzFeed editor's skillset — eye-catching
  titles, a hook in the first two lines, retention the
  entire way — and the no-customer-mention guardrail is
  enforced, before any post is presented as ready, instead
  of blog drafts shipping on a generalist's once-over.
  (Acceptance suite: engine/tests/blog-expert-role.test.js)

  Scenario: A blog review directive routes to the specialist
    Given a roster that includes the Blog Expert role
    When a directive to review a blog draft is routed
    Then it is assigned to the Blog Expert role

  Scenario: A blog edit-pass directive routes to the specialist
    Given a roster that includes the Blog Expert role
    When a directive to run an edit pass on a blog draft
      is routed
    Then it is assigned to the Blog Expert role

  Scenario: A non-blog directive never routes to the specialist
    Given a roster that includes the Blog Expert role
    When a directive whose work is not blog work is routed
    Then it is never assigned to the Blog Expert role

  Scenario: The specialist's model assignment is its own
    Given per-role configuration where the Blog Expert
      has its own configured LLM
    When the specialist's effective model is resolved
    Then it is the specialist's configured model,
      independent of other roles' overrides — including the
      image and video specialists' — and of the crew default

  Scenario: No specialist on the roster, no specialist assignment
    Given a roster with no Blog Expert role
    When a blog directive is routed
    Then the specialist is never named as its assignee and
      the directive follows the normal routing path

  Scenario: A finished review returns a complete recorded pass
    Given a finished blog review
    When its recorded pass is checked
    Then it is complete only when it carries at least three
      title options with a chosen title, a hook check,
      retention notes, and a guardrail check recorded
      clean, and a pass missing any element is reported
      incomplete, naming what is missing

  Scenario: The guardrail scan catches a customer mention
    Given a blog draft containing a customer or
      potential-customer name or identifying detail
    When the guardrail scan runs
    Then every such mention is returned, and no pass over
      that draft can be recorded clean until the mentions
      are anonymized

  Scenario: The specialist ships with a best-fit default model
    Given a fresh crew with no operator model configuration
    When the Blog Expert's effective model is resolved
    Then it is the specialist's shipped best-fit default
      assignment, not the crew default, and an operator
      override replaces the shipped default while removing
      the override restores it
