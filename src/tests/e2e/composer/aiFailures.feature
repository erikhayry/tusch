Feature: When the AI fails

  @REQ-009
  Scenario Outline: A provider failure shows a readable message
    When making a comic from a story fails with <failure>
    Then the activity card says "<message>", never raw JSON or "Internal Error"
    And the server's own words are behind "Show details"
    And I stay on the "Create New Comic" page

    Examples:
      | failure           | message                                          |
      | a rejected key    | OpenAI didn't accept the key                     |
      | a rate limit      | AI provider rate limit reached, try again shortly |
      | an upstream error | OpenAI couldn't answer just now.                 |

  @REQ-185-2
  Scenario Outline: An unusable AI answer shows a friendly message with details
    When the AI answers <request> with something the app can't use
    Then I see "<message>" and a collapsed "Show details" with the technical message
    And I stay where I was and nothing is saved
    When I submit again
    Then the AI error is gone

    Examples:
      | request        | message                                               |
      | making a comic | The AI returned something we couldn't use. Try again. |
      | a panel image  | The AI didn't return an image. Try again.             |

  @REQ-762-2
  Scenario: A comic with no panels asks for the article's text
    When the AI answers making a comic from the article "https://example.com/article" with no panels
    Then I see "The AI couldn't make panels from this source." and "Paste the article's text into the source field and try again." on the "Create New Comic" page
    And no comic or cover is made
    And the generation API answers the same request with the same failure
