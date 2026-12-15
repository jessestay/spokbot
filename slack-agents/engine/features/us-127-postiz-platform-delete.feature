Feature: The bundled Postiz tool deletes a published post from the platform itself (US-127)
  As a Spokbot operator, I want the Postiz tool that ships in
  the default install to delete a published Facebook post from
  Facebook itself and prove it gone before marking anything
  deleted, so that a duplicated or mistaken post is removed by
  a tool call instead of a fragile browser session.
  (Acceptance suite: engine/tests/postiz-tool-delete.test.js)
  (Live acceptance: the Gate 4 duplicate drill in the launch
  driver's TOOL-INTEGRATION TEST ROSTER — a mock-only pass does
  not count)

  Scenario: The duplicate drill — a throwaway post is deleted from Facebook
    Given a throwaway post published to the Facebook Page
      through Postiz, and a control post on the same Page
    When the operator calls the tool's delete with the
      throwaway post's Postiz ID
    Then the Graph API delete is issued for that post with the
      Page token, a read of the platform post afterwards
      reports it unavailable, the Postiz record is marked
      deleted through the public API, and the control post is
      still live

  Scenario: A successful delete response is not proof the post is gone
    Given the platform delete call returns success
    When the verification read still shows the post live
    Then the tool reports failure and does not mark the Postiz
      record deleted

  Scenario: The tool works on any install from config alone
    Given a fresh Spokbot install
    When the operator sets the Postiz base URL and API key in
      the tool's config
    Then the tool works against that install's Postiz with no
      code change and no other install's values present

  Scenario: An unresolvable post ID deletes nothing
    Given a Postiz post ID that does not resolve to a published
      platform post
    When delete is called
    Then the tool fails with the reason and deletes nothing
      anywhere
