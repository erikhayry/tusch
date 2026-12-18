Feature: When the AI fails

  @REQ-185-3 @sentry
  Scenario: Unexpected AI failures are reported to Sentry without private data
    When a panel image fails with an unusable answer, then with an upstream error
    Then Sentry gets each from the server with only the error message and kind
    And no prompt, AI output or API key
    But a rejected key, a missing permission, a rate limit or invalid input sends nothing
