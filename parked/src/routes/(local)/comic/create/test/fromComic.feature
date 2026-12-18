Feature: A new comic with the same characters

  @REQ-499-3
  Scenario: A custom style is carried over with its description
    Given I made a comic from the article "https://example.com/article" in the "Custom" style, described "Thick ink lines and pastel colours"
    When I start a new comic with its characters
    Then "Custom" is chosen and its description reads "Thick ink lines and pastel colours"
