Feature: Language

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
