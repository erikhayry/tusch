Feature: Language

  @REQ-410-1
  Scenario: Making a comic keeps my language
    Given I chose Swedish
    When I make a comic in Swedish from the article "https://example.com/article"
    Then the comic's page is in Swedish

  @REQ-410-2
  Scenario: Moving around the app keeps my language
    Given I made a comic from the article "https://example.com/article"
    And I chose Swedish
    When I open it from my library, open its first panel, go back to the comic, read it and go to "Alla serier"
    Then every page I land on is in Swedish

  @REQ-294-4
  Scenario: The phone header keeps the navigation in a menu
    Given I made a comic from the article "https://example.com/article"
    When I open its page on a phone
    Then the header shows "Tusch", the "EN" language menu, the Menu button and the Theme button, in that order on one row
    And the Comics and Settings links are in the menu, not in the header

  @REQ-444-2
  Scenario: Switching to Swedish on a phone
    Given I made a comic from the article "https://example.com/article"
    And I'm on its page on a phone
    When I choose "SV" from the language menu in the header
    Then the comic's page is in Swedish
    And the language menu shows "SV"

  @REQ-444-3
  Scenario: Switching back to English on a phone
    Given I made a comic from the article "https://example.com/article"
    And I'm on its page in Swedish on a phone
    When I choose "EN" from the language menu in the header
    Then the comic's page is in English
