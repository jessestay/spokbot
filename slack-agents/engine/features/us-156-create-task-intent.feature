Feature: US-156 — a create-from-idea task is never resolved as a locate task
  Persona campaign R-CEO-2 (Gate 3) failed its re-run because Exec PM
  treated "Take the launch one-pager from idea to reviewed draft" as a
  request to locate an existing file, and closed it by asking the user
  for the exact filename.

  Scenario: The R-CEO-2 prompt classifies as create
    Given the task "Take the launch one-pager from idea to reviewed draft by Friday."
    When the task intent classifier runs
    Then the intent is create

  Scenario: Creation verbs aimed at deliverables classify as create
    Given a task with a creation verb aimed at a deliverable
    When the task intent classifier runs
    Then the intent is create

  Scenario: A genuine locate ask classifies as locate
    Given a task asking to find or read an existing artifact
    When the task intent classifier runs
    Then the intent is locate

  Scenario: Empty input invents nothing
    Given an empty or non-string task text
    When the task intent classifier runs
    Then the intent is other

  Scenario: A not-found reply to a create task is flagged
    Given a create task and a reply saying the file was not found and asking for the exact filename
    When the create-task reply check runs
    Then a create_task_misread_as_locate violation is returned

  Scenario: A working reply to a create task passes
    Given a create task and a reply reporting decomposition, delegation, or a produced draft
    When the create-task reply check runs
    Then no violation is returned

  Scenario: A not-found reply to a locate task is honest and passes
    Given a locate task and a reply reporting the file was not found
    When the create-task reply check runs
    Then no violation is returned

  Scenario: The R-CEO-2 shape cannot post as a completion
    Given the create-from-idea prompt, a file search, and a filename clarification reply
    When the reply check runs
    Then the misread is flagged
