Feature: Language

  @REQ-410-1
  Scenario: Making a comic keeps my language
    Given I chose Swedish
    When I make a comic from the article "https://example.com/article"
    Then the comic's page is in Swedish

  @REQ-410-2
  Scenario: Moving around the app keeps my language
    Given I made a comic from the article "https://example.com/article"
    And I chose Swedish
    When I open it from my library, open its first panel, go back to the comic, read it and go to "Alla serier"
    Then every page I land on is in Swedish

  @REQ-410-3
  Scenario: Deleting my last comic keeps my language
    Given I made a comic from the article "https://example.com/article"
    And I chose Swedish
    When I delete every comic from my library
    Then I am on the "Skapa ny serie" page in Swedish
