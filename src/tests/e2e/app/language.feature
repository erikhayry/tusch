Feature: Language

  @REQ-410-2
  Scenario: Moving around the app keeps my language
    Given I made a comic from the article "https://example.com/article"
    And I chose Swedish
    When I open it from my library, open its first panel, go back to its cover, read it and follow "Library" in the Reader's bar
    Then every page I land on is in Swedish

  @REQ-1076-1
  Scenario Outline: A first visit follows my browser's language
    Given my browser asks for <languages>, and I have never chosen a language
    When I open my library
    Then the app is in <language>, and the page says it is

    Examples:
      | languages             | language |
      | "sv-SE"               | Swedish  |
      | "sv"                  | Swedish  |
      | "sv-FI"               | Swedish  |
      | "de", then "sv"       | Swedish  |
      | "en-GB", then "sv-SE" | English  |
      | "de"                  | English  |

  @REQ-1076-2
  Scenario: The language I chose wins over my browser's
    Given my browser asks for "sv-SE"
    And I chose English in Settings
    When I reload the page
    Then the app is in English
