Feature: Comic cover

  @REQ-413-1
  Scenario: Generate a new cover with instructions
    Given I made a comic from the article "https://example.com/article"
    When I generate a new cover with the instructions "Make it night"
    Then the comic page shows the new cover in place of the old one
    And my instructions "Make it night" were sent with the request

  @REQ-413-2
  Scenario: Send the current cover as reference
    Given I made a comic from the article "https://example.com/article"
    When I tick "Include Image in instructions" and generate a new cover
    Then the current cover was sent with the request as a reference

  @REQ-413-3
  Scenario: Restore the previous cover
    Given I made a comic from the article "https://example.com/article"
    And I generated a new cover
    When I restore the previous cover
    Then the comic page shows the cover it had before, with all its variants
    And it no longer offers to restore a previous cover

  @REQ-413-4
  Scenario: The previous cover can still be restored after a reload
    Given I made a comic from the article "https://example.com/article"
    And I generated a new cover
    When I reload the page
    Then it offers to restore the previous cover

  @REQ-413-5
  Scenario: Only the cover just before the latest one is kept
    Given I made a comic from the article "https://example.com/article"
    And I generated a new cover twice
    When I restore the previous cover
    Then the comic page shows the cover from the first time I generated one
    And it no longer offers to restore a previous cover

  @REQ-413-6
  Scenario: A cover that was never replaced has nothing to restore
    Given I made a comic from the article "https://example.com/article"
    Then it offers to generate a new cover
    And it doesn't offer to restore a previous cover

  @REQ-413-7
  Scenario: Deleting the cover drops the previous one
    Given I made a comic from the article "https://example.com/article"
    And I generated a new cover
    When I delete the cover
    Then it offers "Add Cover" and nothing to restore

  @REQ-413-8
  Scenario: Focus moves to "Generate new cover" after a restore
    Given I made a comic from the article "https://example.com/article"
    And I generated a new cover
    When I restore the previous cover
    Then the "Generate new cover" button has keyboard focus

  @REQ-413-9
  Scenario: A cover missing a variant offers both forms
    Given I made a comic from the article "https://example.com/article"
    And I removed its landscape cover
    Then it offers "Create landscape cover" and "Generate new cover"
