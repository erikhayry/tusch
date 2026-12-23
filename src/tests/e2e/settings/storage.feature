Feature: How much storage my comics use

  Settings ends with "Storage": what my comics, their images and my saved styles take in this
  browser, and how much the browser allows (#1031).

  @REQ-1031-1
  Scenario: See what my comics use
    Given I made a comic from the article "https://example.com/article"
    And its images take 12 MB more than they did
    When I open Settings
    Then "Storage" says what everything I saved takes in this browser, and what it allows

  @REQ-1031-2
  Scenario: Deleting a comic frees its space
    Given I made two comics from the article "https://example.com/article"
    And the first one's images take 12 MB more than they did
    When I delete the first one from my library
    And I open Settings
    Then "Storage" says my comics use less than 1 MB

  @REQ-1031-3
  Scenario: A browser that doesn't say what it allows
    Given I made a comic from the article "https://example.com/article"
    And my browser doesn't say how much it allows
    When I open Settings
    Then "Storage" says what my comics use, and nothing about what is allowed

  @REQ-1031-4
  Scenario Outline: With nothing saved there is nothing to add up
    Given I have never used the app
    When I open Settings in <language>
    Then "Storage" says that nothing is saved yet

    Examples:
      | language |
      | English  |
      | Swedish  |
