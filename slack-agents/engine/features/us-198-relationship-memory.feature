Feature: Relationship memory carries the provenance of every fact (US-198)
  As the owner of a Spokbot crew that keeps notes on the
  people and groups in my life, I want every remembered fact
  to carry where it came from and to be fully removable on
  my instruction, so that the crew can always answer "how do
  you know that?" and a fact I tell it to forget is actually
  gone.
  (Acceptance suite: engine/tests/relationship-memory.test.js)

  Scenario: A fact is stored with its provenance
    Given a fact and a source carrying a description and a
      date
    When the fact is recorded for a person
    Then it is stored with its provenance attached and
      returned as an active fact with an id

  Scenario: A fact with no usable source is rejected
    Given a fact with no source, or a source missing its
      description or its date
    When recording is attempted
    Then it is rejected and nothing is stored for that
      person

  Scenario: A stored fact can be explained
    Given a stored fact
    When the crew is asked to explain it
    Then the explanation returns the fact with its full
      provenance: the source, and the supersession pointers
      in both directions where they exist

  Scenario: An unknown fact explains as null
    Given a fact id that does not exist for the person
    When the crew is asked to explain it
    Then the result is null rather than an invented
      provenance

  Scenario: A contradicting fact supersedes, never overwrites
    Given an active fact and a new fact with the same key
      but different text
    When the new fact is recorded
    Then the older fact is marked superseded with a pointer
      to the newer one, the newer fact points back, and
      neither fact's text is silently overwritten

  Scenario: A forget instruction removes every matched copy
    Given a person's record holding matching facts in both
      active and superseded states
    When a forget instruction matching them is applied
    Then every matching fact is removed, the returned count
      equals the number removed, and no matching copy
      remains anywhere in the record

  Scenario: Forgetting for one person leaves other people untouched
    Given two people's records
    When a forget instruction is applied to one person
    Then the other person's facts are untouched
