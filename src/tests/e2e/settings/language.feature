Feature: Language

  @REQ-294-3
  Scenario Outline: Settings switches the language at every width
    When I open Settings on a <width> px wide screen
    Then its "Language" group shows "English" chosen
    When I choose "Svenska" there
    Then Settings is in Swedish at once, and "Svenska" is chosen
    When I choose "English" there
    Then Settings is in English
    Examples:
      | width |
      | 1024  |
      | 320   |

  @REQ-444-2
  Scenario: Switching to Swedish on a phone
    Given I made a comic from the article "https://example.com/article"
    And I'm on Settings on a phone
    When I choose "Svenska" in the "Language" group
    Then Settings is in Swedish
    And the comic's workspace is in Swedish when I open it

  @REQ-444-3
  Scenario: Switching back to English on a phone
    Given I made a comic from the article "https://example.com/article"
    And I'm on Settings in Swedish on a phone
    When I choose "English" in the "Language" group
    Then Settings is in English
    And the comic's workspace is in English when I open it
