Feature: When the AI fails

  @REQ-009
  Scenario Outline: A provider failure shows a readable message
    When making a comic from the article "https://example.com/article" fails with <failure>
    Then I see "<message>", never raw JSON or "Internal Error"
    And I stay on the "Create New Comic" page

    Examples:
      | failure           | message                                           |
      | a rejected key    | API key is invalid or rejected                    |
      | a rate limit      | AI provider rate limit reached, try again shortly |
      | an upstream error | AI provider request failed (HTTP 500): boom       |

  @REQ-185-1
  Scenario Outline: An image request that gets no image is tried once more
    Given I made a comic from the article "https://example.com/article"
    When the AI answers my first request for <image> without an image
    Then the second try succeeds and I see the image, with no error
    But when both answers have no image, I see "The AI didn't return an image. Try again."

    Examples:
      | image         |
      | a panel image |
      | a new cover   |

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
      | a new cover    | The AI didn't return an image. Try again.             |

  @REQ-185-3 @sentry
  Scenario: Unexpected AI failures are reported to Sentry without private data
    When a panel image fails with an unusable answer, then with an upstream error
    Then Sentry gets each from the server with only the error message and kind
    And no prompt, AI output or API key
    But a rejected key, a missing permission, a rate limit or invalid input sends nothing

  @REQ-373-1
  Scenario: A comic with no panels is rejected
    When the AI answers making a comic from the article "https://example.com/article" with no panels
    Then I see "The AI returned something we couldn't use. Try again." on the "Create New Comic" page
    And no comic or cover is made
    And the generation API answers the same request with the same failure
