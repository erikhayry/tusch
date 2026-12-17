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
