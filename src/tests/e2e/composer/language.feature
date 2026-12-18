Feature: Language

  @REQ-410-1
  Scenario: Making a comic keeps my language
    Given I chose Swedish
    When I make a comic in Swedish from the article "https://example.com/article"
    Then the comic's page is in Swedish
