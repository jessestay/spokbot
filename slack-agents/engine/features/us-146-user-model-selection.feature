Feature: A user can pick the crew's models in chat (US-146)
  As a person working with the Spokbot crew in Slack, I want to
  ask in plain language to switch a tier or a Bot to a different
  model and be told what is actually in effect, so that choosing
  the models my crew runs on is something I do in conversation,
  not by editing a server config file.
  (Acceptance suite: engine/tests/user-model-selection.test.js)

  Scenario: A tier-switch ask is classified
    Given a chat message asking to switch a named tier to a
      named model, and an ordinary task message
    When the selection classification is made
    Then the first is classified as a tier selection carrying
      that tier and model, and the task message is classified
      as no selection request

  Scenario: A per-Bot ask is classified with the roster id
    Given a chat message asking for a named Bot to use a named
      model
    When the selection classification is made
    Then the request is classified as a role selection carrying
      that Bot's roster id and that model

  Scenario: A what-is-in-effect ask is classified as show
    Given a chat message asking what model a tier or a Bot is
      currently using
    When the selection classification is made
    Then the request is classified as a show request for that
      tier or Bot

  Scenario: A tier selection makes the model the chain head
    Given a tier selection for a model the installation can
      serve
    When the selection is applied to the routing configuration
    Then the chosen model is the head of that tier's chain, the
      previous models remain behind it as fallbacks, and no
      other tier changes

  Scenario: A role selection changes only that role
    Given a role selection for a model the installation can
      serve
    When the selection is applied
    Then that role's configured model is the chosen model and
      every other role's assignment is unchanged

  Scenario: An unavailable model is refused and never written
    Given a selection naming a model that is not among the
      installation's available models
    When the selection is applied
    Then it is refused with the reason unknown_model, the
      configuration is returned unchanged, and the unavailable
      model appears nowhere in the resulting configuration

  Scenario: An unknown tier is refused
    Given a selection naming a tier that does not exist in the
      configuration
    When the selection is applied
    Then it is refused with the reason unknown_tier and the
      configuration is returned unchanged

  Scenario: Applying a selection never mutates the input config
    Given any selection and a routing configuration
    When the selection is applied
    Then the configuration object passed in is not mutated

  Scenario: Replies say what changed, or that nothing did
    Given an applied selection and a refused selection
    When the user-facing replies are built
    Then the success reply names what changed and the model now
      in effect, and the refusal reply names the requested
      model, states that nothing was changed, and lists the
      models that can be picked

  Scenario: The effective selection can be described
    Given a routing configuration
    When the effective selection is described for a tier and
      for a role
    Then the tier description names the tier's current head
      model, the role description names the role's override
      when one is set, and the crew default when none is
