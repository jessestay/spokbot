Feature: US-174 — A role builds its own weights: train on data its user gives it, when asked
  US-FW-094 (Jesse, Dec 9, 2026, 08:15 MST): a Spokbot role, as a
  skillset with tools, can build its own weights and models and
  train with data given to it when asked. The engine module
  utils/modelTraining.js owns the records, the explicit-ask gate,
  the resource budget, and the provenance chain; the runner behind
  it owns the compute. Training never starts without an explicit
  ask, jobs fail visibly, and no weights are registered before
  they are evaluated. (Acceptance suite:
  engine/tests/model-training.test.js)

  Scenario: No explicit ask, no training
    Given a configured training job with no explicit ask from the user on record
    When a start is attempted
    Then the start is refused with the named error no-explicit-ask
    And the job stays configured and no training runs

  Scenario: An explicit ask starts the job and is recorded on it
    Given a configured training job and an explicit ask recorded from the user's own request
    When the job is started
    Then the job enters running with the ask recorded on the job record
    And on completion its status is completed

  Scenario: A user-given dataset is registered with its provenance
    Given a dataset the user provides at a source path
    When the role registers it with a name and provenance
    Then a dataset record exists carrying the name, the registering role, the source path, the measured size, the format, the full provenance, and the registration time

  Scenario: A defective dataset registration is refused by name
    Given a dataset registration missing its name, its source path, or its provenance, or naming a source path that does not exist
    When registration is attempted
    Then it is refused with the named error for that defect
    And no dataset record is created

  Scenario: A defective job configuration is refused by name
    Given a job configuration naming an unregistered dataset, an unsupported method, no base model, or no budget
    When the job is configured
    Then it is refused with the named error for that defect
    And no job record is created

  Scenario: The budget stops a job that overruns
    Given a running job whose tracked time exceeds its configured budget
    When the budget is spent
    Then the job is stopped with a budget-exceeded failure record
    And its weights cannot be registered

  Scenario: A runner failure is a visible failure, never a completion
    Given a running job whose runner fails with an error
    When the job's status is read
    Then the status is failed with the runner's error recorded on the job
    And registering its weights is refused with job-not-complete

  Scenario: Status answers carry the whole record
    Given any training job
    When its status is asked for
    Then the answer carries its status, its budget usage against the configured budget, its recorded ask, and its evaluation and failure records when they exist
    And given an unknown job id, the answer is the named error job-not-found

  Scenario: Unevaluated weights cannot be registered
    Given a completed job with no evaluation on record
    When its weights are registered
    Then registration is refused with evaluation-missing
    And no artifact is created

  Scenario: A failed evaluation blocks registration and stays on record
    Given a completed job whose evaluation ran and failed
    When its weights are registered
    Then registration is refused with evaluation-failed
    And the evaluation results remain on the job record

  Scenario: Passing weights register with their full provenance
    Given a completed job with a passing evaluation
    When its weights are registered under a name
    Then a weights artifact exists carrying the name, the weights path, the base model, the method and parameters, the dataset id with its provenance snapshotted in, the evaluation results, the producing role, and the registration time

  Scenario: Any role can find registered weights by name
    Given a registered weights artifact
    When any role looks it up by name
    Then the artifact record is returned with its full provenance
    And given a name that was never registered, the lookup returns the named error weights-not-found, never a different artifact

  Scenario: The model-training skill loads like any role skill
    Given a role carrying a model-training skill with valid frontmatter
    When the role's skills are loaded through the per-role skills loader
    Then the model-training skill loads with zero errors
