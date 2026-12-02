Feature: Comic library

  @REQ-002
  Scenario: Delete a comic I made
    Given I made a comic from the article "https://example.com/article"
    When I delete it from my library
    Then my library no longer shows it
    And it is no longer saved in this browser
