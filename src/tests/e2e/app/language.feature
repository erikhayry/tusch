Feature: Language

  @REQ-410-2
  Scenario: Moving around the app keeps my language
    Given I made a comic from the article "https://example.com/article"
    And I chose Swedish
    When I open it from my library, open its first panel, go back to its cover, read it and follow "Library" in the Reader's bar
    Then every page I land on is in Swedish
