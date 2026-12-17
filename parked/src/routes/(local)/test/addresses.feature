Feature: Comics live in the browser, at their own addresses

  @REQ-027
  Scenario Outline: The raw view shows the comic data
    When <making>
    And I open its raw view
    Then it shows the comic's id, title and story as JSON, <source>

    Examples:
      | making                                                                  | source             |
      | I make a comic from a story                                             | and no source      |
      | I make a comic from the article "https://example.com/article" and a story | and its source     |
